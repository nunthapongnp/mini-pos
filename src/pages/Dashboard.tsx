import { useState, useEffect, useMemo, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  startOfDay, endOfDay, startOfWeek, endOfWeek, startOfMonth, endOfMonth,
  format
} from 'date-fns';
import { th } from 'date-fns/locale';
import {
  DollarSign, Receipt, TrendingUp, Calendar, Clock,
  MapPin, AlertCircle, Download, Power, Plus, Bell
} from 'lucide-react';
import PosSelect from '../components/layout/PosSelect';
import {
  Button,
  Spinner
} from '@heroui/react';
import HeroDatePicker from '../components/layout/HeroDatePicker';
import type {
  Branch,
  Transaction,
  Expense,
  Shift
} from '../types';
import {
  getTransactionsByBranch, getExpensesByBranch, getBranches,
  getShiftsByBranch, closeShift, subscribeTransactionsByBranch
} from '../lib/firestore';
import { toast } from 'sonner';
import { useAuthStore } from '../stores';

type DateRangeType = 'today' | 'week' | 'month' | 'custom';

interface TopMenu {
  name: string;
  count: number;
  revenue: number;
}

export default function Dashboard() {
  const navigate = useNavigate();
  const { userProfile } = useAuthStore();
  const [branches, setBranches] = useState<Branch[]>([]);
  const [selectedBranch, setSelectedBranch] = useState<string>('all');
  const [dateRangeType, setDateRangeType] = useState<DateRangeType>('today');
  const [customStartDate, setCustomStartDate] = useState('');
  const [customEndDate, setCustomEndDate] = useState('');

  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [activeShifts, setActiveShifts] = useState<Shift[]>([]);
  const [loading, setLoading] = useState(false);
  const [newOrdersCount, setNewOrdersCount] = useState(0);

  useEffect(() => {
    const fetchBranches = async () => {
      try {
        const data = await getBranches();
        setBranches(data || []);
      } catch (error) {
        toast.error('ไม่สามารถดึงข้อมูลสาขาได้');
      }
    };
    fetchBranches();
  }, []);

  const dateRange = useMemo(() => {
    const now = new Date();
    switch (dateRangeType) {
      case 'today':
        return { start: startOfDay(now), end: endOfDay(now) };
      case 'week':
        return { start: startOfWeek(now, { weekStartsOn: 1 }), end: endOfWeek(now, { weekStartsOn: 1 }) };
      case 'month':
        return { start: startOfMonth(now), end: endOfMonth(now) };
      case 'custom':
        if (customStartDate && customEndDate) {
          return {
            start: startOfDay(new Date(customStartDate)),
            end: endOfDay(new Date(customEndDate))
          };
        }
        return { start: startOfDay(now), end: endOfDay(now) };
      default:
        return { start: startOfDay(now), end: endOfDay(now) };
    }
  }, [dateRangeType, customStartDate, customEndDate]);

  useEffect(() => {
    const fetchData = async () => {
      setLoading(true);
      try {
        let allTransactions: Transaction[] = [];
        let allExpenses: Expense[] = [];
        let allActiveShifts: Shift[] = [];

        const branchIds = selectedBranch === 'all'
          ? branches.map(b => b.branch_id)
          : [selectedBranch];

        for (const branchId of branchIds) {
          if (!branchId) continue;

          const txs = await getTransactionsByBranch(branchId, dateRange.start, dateRange.end);
          allTransactions = [...allTransactions, ...(txs || [])];

          const exps = await getExpensesByBranch(branchId, dateRange.start, dateRange.end);
          allExpenses = [...allExpenses, ...(exps || [])];

          const shifts = await getShiftsByBranch(branchId, new Date(2000, 0, 1), new Date(2100, 0, 1));
          if (shifts) {
            allActiveShifts = [...allActiveShifts, ...shifts.filter(s => s.status === 'active')];
          }
        }

        setTransactions(allTransactions);
        setExpenses(allExpenses);
        setActiveShifts(allActiveShifts);
      } catch (error) {
        console.error(error);
        toast.error('เกิดข้อผิดพลาดในการดึงข้อมูล');
      } finally {
        setLoading(false);
      }
    };

    if (branches.length > 0) {
      fetchData();
    }
  }, [selectedBranch, branches, dateRange]);

  // Real-time subscription for new orders count
  useEffect(() => {
    if (branches.length === 0) return;

    const branchIds = selectedBranch === 'all'
      ? branches.map(b => b.branch_id)
      : [selectedBranch];

    const unsubscribes = branchIds
      .filter(Boolean)
      .map(branchId =>
        subscribeTransactionsByBranch(branchId, dateRange.start, dateRange.end, (txs) => {
          setNewOrdersCount(txs.filter(tx => tx.status !== 'cancelled' && tx.status !== 'served').length);
        })
      );

    return () => unsubscribes.forEach(unsub => unsub());
  }, [selectedBranch, branches, dateRange]);

  const handleForceCloseShift = async (shiftId: string) => {
    try {
      await closeShift(shiftId);
      toast.success('ปิดกะสำเร็จ');
      setActiveShifts(prev => prev.filter(s => s.shift_id !== shiftId));
    } catch (error) {
      toast.error('ไม่สามารถปิดกะได้');
    }
  };

  // Calculations
  const totalSales = transactions.reduce((sum, tx) => sum + (tx.net_total || 0), 0);
  const totalExpenses = expenses.reduce((sum, exp) => sum + (exp.amount || 0), 0);
  const profit = totalSales - totalExpenses;
  const totalBills = transactions.length;
  const avgPerBill = totalBills > 0 ? totalSales / totalBills : 0;

  // Top selling menus
  const itemCounts: Record<string, { count: number; revenue: number }> = {};
  transactions.forEach(tx => {
    if (tx.items) {
      tx.items.forEach(item => {
        if (!itemCounts[item.name]) itemCounts[item.name] = { count: 0, revenue: 0 };
        itemCounts[item.name].count += item.qty || 1;
        itemCounts[item.name].revenue += (item.price * (item.qty || 1));
      });
    }
  });

  const topMenus: TopMenu[] = Object.entries(itemCounts)
    .map(([name, data]) => ({ name, ...data }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 10);

  // Peak hours calculation
  const hourCounts = Array(24).fill(0);
  transactions.forEach(tx => {
    const txDate = tx.timestamp && 'toDate' in tx.timestamp ? tx.timestamp.toDate() : new Date();
    hourCounts[txDate.getHours()] += 1;
  });
  const maxHourCount = Math.max(...hourCounts, 1);

  const rangeLabels: Record<DateRangeType, string> = {
    today: 'วันนี้',
    week: 'สัปดาห์นี้',
    month: 'เดือนนี้',
    custom: 'กำหนดเอง',
  };

  const getTransactionDate = (timestamp: Transaction['timestamp']) => {
    if (!timestamp) return null;
    if (timestamp instanceof Date) return timestamp;
    if ('toDate' in timestamp) return timestamp.toDate();
    return null;
  };

  const recentTransactions = [...transactions]
    .sort((a, b) => (getTransactionDate(b.timestamp)?.getTime() || 0) - (getTransactionDate(a.timestamp)?.getTime() || 0))
    .slice(0, 6);
  const paymentQueue = transactions
    .filter(tx => tx.status === 'completed')
    .slice(0, 6);
  const selectedBranchName = selectedBranch === 'all'
    ? 'ทุกสาขา'
    : branches.find(branch => branch.branch_id === selectedBranch)?.name || 'ไม่ทราบสาขา';

  const handleCreateOrder = () => {
    if (userProfile?.role === 'owner') {
      toast.info('บัญชีเจ้าของดูภาพรวมได้ แต่ไม่สามารถเปิดหน้าขายได้');
      return;
    }
    navigate('/pos');
  };

  const summaryCards: { label: string; value: string; note: string; icon: ReactNode; accent: string; highlighted?: boolean }[] = [
    {
      label: 'New Orders',
      value: newOrdersCount.toLocaleString(),
      note: 'Updated in real-time',
      icon: <Bell size={24} />,
      accent: 'bg-white/15 text-white',
      highlighted: true,
    },
    {
      label: 'Total Sales',
      value: `฿${totalSales.toLocaleString()}`,
      note: `${selectedBranchName} / ${rangeLabels[dateRangeType]}`,
      icon: <DollarSign size={24} />,
      accent: 'bg-[var(--pos-teal-soft)] text-[var(--pos-teal)]',
    },
    {
      label: 'Total Orders',
      value: totalBills.toLocaleString(),
      note: `${avgPerBill.toLocaleString(undefined, { maximumFractionDigits: 0 })} average bill`,
      icon: <Receipt size={24} />,
      accent: 'bg-[#eef1fb] text-[#4057a8]',
    },
    {
      label: 'Net Profit',
      value: `฿${profit.toLocaleString()}`,
      note: `Expenses ฿${totalExpenses.toLocaleString()}`,
      icon: <TrendingUp size={24} />,
      accent: profit >= 0 ? 'bg-[#e6f8ea] text-emerald-700' : 'bg-red-50 text-red-600',
    },
  ];

  return (
    <div className="min-h-full bg-[#f3f4ef] p-5 lg:p-8">
      <header className="mb-6 flex flex-col gap-4 xl:flex-row xl:items-end xl:justify-between">
        <div>
          <h1 className="text-3xl font-black text-[var(--pos-text)]">Nice! We have a lot of orders</h1>
          <p className="mt-1 text-sm font-medium text-[var(--pos-muted)]">ภาพรวมยอดขาย รายจ่าย และสถานะกะล่าสุด</p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <p className="rounded-lg bg-white px-4 py-2 text-sm font-bold text-[var(--pos-text)]">
            {(() => {
              const now = new Date();
              const day = format(now, 'EEEE', { locale: th });
              const date = format(now, 'dd MMMM', { locale: th });
              const yearAD = now.getFullYear();
              return `${day} ${date} ${yearAD}`;
            })()}
          </p>
          <Button
            isDisabled
            variant="secondary"
            className="pos-btn-soft min-h-10"
          >
            <Download size={18} />
            ส่งออกข้อมูล
          </Button>
        </div>
      </header>

      <section className="pos-card-flat mb-6 p-4">
        <div className="flex flex-col gap-4 xl:flex-row xl:items-end">
          <div className="min-w-[220px] flex-1 space-y-2">
            <label className="flex items-center gap-1 text-sm font-bold text-[var(--pos-muted)]">
              <MapPin size={16} /> สาขา
            </label>
            <PosSelect
              value={selectedBranch}
              onChange={(v) => setSelectedBranch(v || 'all')}
              placeholder="ทุกสาขา"
              className="w-full"
              options={[
                { value: 'all', label: 'ทุกสาขา' },
                ...branches.map(b => ({ value: b.branch_id, label: b.name }))
              ]}
            />
          </div>

          <div className="flex-[2] space-y-2">
            <label className="flex items-center gap-1 text-sm font-bold text-[var(--pos-muted)]">
              <Calendar size={16} /> ช่วงเวลา
            </label>
            <div className="flex flex-wrap gap-2">
              {(['today', 'week', 'month', 'custom'] as DateRangeType[]).map((type) => (
                <Button
                  key={type}
                  variant="secondary"
                  size="sm"
                  onPress={() => setDateRangeType(type)}
                  className={dateRangeType === type ? 'pos-btn-teal min-h-10 px-5' : 'pos-btn-soft min-h-10 px-5'}
                >
                  {rangeLabels[type]}
                </Button>
              ))}
            </div>
          </div>

          {dateRangeType === 'custom' && (
            <div className="flex flex-1 items-end gap-2">
              <HeroDatePicker
                value={customStartDate}
                onChange={setCustomStartDate}
                className="w-full"
                placeholder="เริ่มต้น"
              />
              <span className="mb-3 text-[var(--pos-muted)]">-</span>
              <HeroDatePicker
                value={customEndDate}
                onChange={setCustomEndDate}
                className="w-full"
                placeholder="สิ้นสุด"
              />
            </div>
          )}
        </div>
      </section>

      <section className="mb-6 grid grid-cols-1 gap-5 md:grid-cols-2 2xl:grid-cols-4">
        {summaryCards.map((card) => (
          <div key={card.label} className={`${card.highlighted ? 'bg-[var(--pos-teal)] text-white' : 'pos-card-flat'} rounded-lg p-5`}>
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className={`text-lg font-bold ${card.highlighted ? 'text-white' : 'text-[var(--pos-text)]'}`}>{card.label}</p>
                <p className={`mt-3 text-4xl font-light tracking-normal lg:mt-5 lg:text-5xl ${card.highlighted ? 'text-white' : 'text-[var(--pos-text)]'}`}>
                  {card.value}
                </p>
                <p className={`mt-2 text-sm font-medium lg:mt-4 ${card.highlighted ? 'text-white/80' : 'text-[var(--pos-muted)]'}`}>{card.note}</p>
              </div>
              <div className={`grid h-12 w-12 place-items-center rounded-lg ${card.accent}`}>
                {card.icon}
              </div>
            </div>
          </div>
        ))}
      </section>

      <section className="grid grid-cols-1 gap-5 2xl:grid-cols-[1fr_1fr_360px]">
        <div className="pos-card-flat p-5">
          <div className="mb-5 flex items-center justify-between gap-3">
            <h2 className="text-2xl font-black text-[var(--pos-text)]">Order List</h2>
            <span className="status-pill status-ready">{recentTransactions.length} bills</span>
          </div>

          {loading ? (
            <div className="py-12 text-center">
              <Spinner size="lg" />
            </div>
          ) : recentTransactions.length > 0 ? (
            <div className="space-y-3 overflow-y-auto pr-1" style={{ maxHeight: 'calc((3.25rem + 0.75rem) * 4)' }}>
              {recentTransactions.map((tx, index) => {
                const txDate = getTransactionDate(tx.timestamp);
                return (
                  <div key={tx.tx_id} className="flex items-center gap-3 rounded-lg border border-[var(--pos-border)] bg-white p-3">
                    <span className={`queue-badge ${index % 3 === 2 ? 'is-yellow' : ''}`}>{tx.queue_number || index + 1}</span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-black text-[var(--pos-text)]">{tx.items?.[0]?.name || 'Order'}</p>
                      <p className="text-sm font-medium text-[var(--pos-muted)]">{tx.items?.length || 0} Items</p>
                    </div>
                    <div className="text-right">
                      <span className={`status-pill ${tx.status === 'served' ? 'status-completed' : 'status-progress'}`}>
                        {tx.status === 'served' ? 'Completed' : 'In Progress'}
                      </span>
                      <p className="mt-1 text-xs font-medium text-[var(--pos-muted)]">{txDate ? format(txDate, 'HH:mm') : '-'}</p>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="rounded-lg bg-[#f7f8f3] py-12 text-center text-[var(--pos-muted)]">
              ยังไม่มีรายการขายในช่วงเวลานี้
            </div>
          )}
        </div>

        <div className="pos-card-flat p-5">
          <div className="mb-5 flex items-center justify-between gap-3">
            <h2 className="text-2xl font-black text-[var(--pos-text)]">Payment</h2>
            <Button
              variant="primary"
              onPress={handleCreateOrder}
              className="pos-btn-primary min-h-10"
            >
              <Plus size={18} />
              Create New Order
            </Button>
          </div>

          {paymentQueue.length > 0 ? (
            <div className="space-y-3">
              {paymentQueue.map((tx, index) => (
                <div key={tx.tx_id} className="flex items-center gap-3 rounded-lg border border-[var(--pos-border)] bg-white p-3">
                  <span className="queue-badge">{tx.queue_number || index + 1}</span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-black text-[var(--pos-text)]">Order #{tx.tx_id.slice(0, 6)}</p>
                    <p className="text-sm font-medium text-[var(--pos-muted)]">{tx.payment_method === 'cash' ? 'Cash payment' : 'Transfer payment'}</p>
                  </div>
                  <span className="font-black text-[var(--pos-text)]">฿{(tx.net_total || 0).toLocaleString()}</span>
                </div>
              ))}
            </div>
          ) : (
            <div className="rounded-lg bg-[#f7f8f3] py-12 text-center text-[var(--pos-muted)]">
              ไม่มีรายการรอชำระในตอนนี้
            </div>
          )}
        </div>

        <aside className="space-y-5">
          <div className="pos-card-flat p-5">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-2xl font-black text-[var(--pos-text)]">Popular Dishes</h2>
              <span className="text-sm font-black text-[var(--pos-teal)]">View All</span>
            </div>
            {topMenus.length > 0 ? (
              <div className="space-y-2">
                {topMenus.slice(0, 5).map((item, index) => (
                  <div key={item.name} className="grid grid-cols-[34px_40px_1fr] items-center gap-3 border-b border-[var(--pos-border)] py-3 last:border-0">
                    <span className="text-sm font-bold text-[var(--pos-muted)]">{String(index + 1).padStart(2, '0')}</span>
                    <span className="grid h-10 w-10 place-items-center rounded-full bg-[var(--pos-yellow-soft)] text-sm font-black text-[var(--pos-teal-dark)]">
                      {item.name.slice(0, 1)}
                    </span>
                    <div className="min-w-0">
                      <p className="truncate font-bold text-[var(--pos-text)]">{item.name}</p>
                      <p className="text-sm text-[var(--pos-muted)]">Orders : <span className="font-black text-[var(--pos-teal)]">{item.count}</span></p>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="rounded-lg bg-[#f7f8f3] py-10 text-center text-[var(--pos-muted)]">
                ไม่มีข้อมูลเมนูขายดี
              </div>
            )}
          </div>

          <div className="pos-card-flat p-5">
            <h2 className="mb-4 flex items-center gap-2 text-2xl font-black text-[var(--pos-text)]">
              <Clock size={22} className="text-[var(--pos-teal)]" />
              Peak Hours
            </h2>
            <div className="mt-4 flex h-44 items-end justify-between gap-1">
              {hourCounts.map((count, hour) => {
                const heightPercent = count === 0 ? 0 : (count / maxHourCount) * 100;
                return (
                  <div key={hour} className="group relative flex flex-1 flex-col items-center gap-1">
                    <div
                      className="w-full rounded-t-sm bg-[var(--pos-teal)]/25 transition-all group-hover:bg-[var(--pos-yellow)]"
                      style={{ height: `${Math.max(heightPercent, 3)}%` }}
                    />
                    <span className="text-[10px] text-[var(--pos-muted)]">{hour}</span>
                    <div className="pointer-events-none absolute -top-8 whitespace-nowrap rounded bg-[#17231f] px-2 py-1 text-xs text-white opacity-0 transition-opacity group-hover:opacity-100">
                      {hour}:00 - {count} บิล
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="pos-card-flat p-5">
            <h2 className="mb-4 flex items-center gap-2 text-2xl font-black text-[var(--pos-text)]">
              <AlertCircle size={22} className="text-red-500" />
              Active Shifts
            </h2>
            {loading ? (
              <div className="py-8 text-center">
                <Spinner size="lg" />
              </div>
            ) : activeShifts.length > 0 ? (
              <div className="space-y-3">
                {activeShifts.map(shift => {
                  const branch = branches.find(b => b.branch_id === shift.branch_id);
                  const openedDate = shift.opened_at && 'toDate' in shift.opened_at ? shift.opened_at.toDate() : null;
                  return (
                    <div key={shift.shift_id} className="rounded-lg border border-red-100 bg-red-50 p-3">
                      <p className="font-bold text-red-800">{branch ? branch.name : 'ไม่ทราบสาขา'} - กะพนักงาน</p>
                      <p className="mt-1 text-sm text-red-600">
                        เปิดเมื่อ: {openedDate ? format(openedDate, 'dd/MM/yyyy HH:mm', { locale: th }) : '-'}
                      </p>
                      <Button
                        variant="danger"
                        size="sm"
                        className="mt-3 min-h-9 rounded-lg text-white"
                        onPress={() => handleForceCloseShift(shift.shift_id)}
                      >
                        <Power size={14} /> บังคับปิดกะ
                      </Button>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="rounded-lg bg-[#f7f8f3] py-8 text-center text-[var(--pos-muted)]">
                ไม่มีกะที่กำลังทำงานอยู่
              </div>
            )}
          </div>
        </aside>
      </section>
    </div>
  );
}
