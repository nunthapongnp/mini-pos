import { useState, useEffect, useRef } from 'react';
import { format } from 'date-fns';
import { Timestamp } from 'firebase/firestore';
import { useTranslation } from 'react-i18next';
import { Check, Clock, RotateCcw, Search, X } from 'lucide-react';
import { toast } from 'sonner';
import { useShiftStore } from '../stores';
import { subscribeTransactions, updateTransaction } from '../lib/firestore';
import { Button, Input } from '@heroui/react';

interface OrderItem {
  name: string;
  qty: number;
  price?: number;
}

interface Transaction {
  tx_id: string;
  queue_number?: string;
  timestamp?: Timestamp;
  payment_method: 'cash' | 'transfer';
  status: 'completed' | 'served' | 'cancelled';
  items?: OrderItem[];
  net_total?: number;
  discount?: number;
}

type OrderTab = 'all' | 'pending' | 'served' | 'cancelled';

export default function Orders() {
  const { t } = useTranslation();
  const { currentShift } = useShiftStore();
  const [activeTab, setActiveTab] = useState<OrderTab>('pending');
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const prevCountRef = useRef(0);

  useEffect(() => {
    if (!currentShift?.shift_id) return;

    const unsubscribe = subscribeTransactions(currentShift.shift_id, (data) => {
      const txData = data as unknown as Transaction[];
      const sortedData = [...txData].sort((a, b) => (b.timestamp?.seconds || 0) - (a.timestamp?.seconds || 0));
      setTransactions(sortedData);

      const pendingCount = txData.filter(t => t.status === 'completed').length;
      if (pendingCount > prevCountRef.current) {
        try {
          const audio = new Audio('data:audio/wav;base64,UklGRnoGAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQoGAACBhYqPb3J1eIR8gYONl6CkrLexuL29v8LExcfJztTW2Nre4OHk5+jp6+zt7vDx8vP09fb3+Pn6+/z9/v8AAQECAwQFBgcICQoLDA0ODxAREhMUFRYXGBkaGxwdHh8gISIjJCUmJygpKissLS4vMDEyMzQ1Njc4OTo7PD0+P0BBQkNERUZHSElKS0xNTk9QUVJTVFVWV1hZWltcXV5fYGFiY2RlZmdoaWprbG1ub3BxcnN0dXZ3eHl6e3x9fn+AgYKDhIWGh4iJiouMjY6PkJGSk5SVlpeYmZqbnJ2en6ChoqOkpaanqKmqq6ytrq+wsbKztLW2t7i5uru8vb6/wMHCw8TFxsfIycrLzM3Oz9DR0tPU1dbX2Nna29zd3t/g4eLj5OXm5+jp6uvs7e7v8PHy8/T19vf4+fr7/P3+/w==');
          audio.play().catch(e => console.log('Audio play error:', e));
        } catch(e) {}
      }
      prevCountRef.current = pendingCount;
    });

    return () => unsubscribe();
  }, [currentShift]);

  if (!currentShift) {
    return (
      <div className="flex h-full min-h-[500px] items-center justify-center bg-[#f3f4ef] p-6">
        <div className="p-8 text-center">
          <h2 className="text-2xl font-black text-[var(--pos-muted)]">{t('orders.storeClosed')}</h2>
          <p className="mt-2 text-[var(--pos-muted)]">{t('orders.openStoreToView')}</p>
        </div>
      </div>
    );
  }

  const pendingOrders = transactions.filter(t => t.status === 'completed');
  const servedOrders = transactions.filter(t => t.status === 'served');
  const cancelledOrders = transactions.filter(t => t.status === 'cancelled');
  const displayOrders = ((activeTab: OrderTab) => {
    switch (activeTab) {
      case "pending":
        return pendingOrders;
      case "served":
        return servedOrders;
      case "cancelled":
        return cancelledOrders;
      default: return [].concat(pendingOrders, servedOrders, cancelledOrders);

    }
  })(activeTab);

  const visibleOrders = displayOrders.filter((order) => {
    const query = searchQuery.trim().toLowerCase();
    if (!query) return true;
    return [
      order.queue_number,
      order.tx_id,
      order.payment_method,
      ...(order.items?.map((item) => item.name) || []),
    ]
      .filter(Boolean)
      .join(' ')
      .toLowerCase()
      .includes(query);
  });

  const handleUpdateStatus = async (txId: string, newStatus: Transaction['status']) => {
    const prevStatus = transactions.find((t) => t.tx_id === txId)?.status;
    setTransactions((prev) =>
      prev.map((t) => (t.tx_id === txId ? { ...t, status: newStatus } : t))
    );
    try {
      await updateTransaction(txId, { status: newStatus });
      toast.success(newStatus === 'served' ? t('orders.served') : t('orders.statusReverted'));
    } catch (error) {
      if (prevStatus) {
        setTransactions((prev) =>
          prev.map((t) => (t.tx_id === txId ? { ...t, status: prevStatus } : t))
        );
      }
      toast.error(t('orders.statusUpdateError'));
    }
  };

  const tabs: { id: OrderTab; label: string; count: number }[] = [
    { id: 'all', label: t('orders.tabAll'), count: pendingOrders.length + servedOrders.length },
    { id: 'pending', label: t('orders.tabPending'), count: pendingOrders.length },
    { id: 'served', label: t('orders.tabCompleted'), count: servedOrders.length },
    { id: 'cancelled', label: t('orders.tabCancelled'), count: cancelledOrders.length },
  ];

  return (
    <div className="min-h-full bg-[#f3f4ef] p-5 lg:p-8">
      <header className="mb-6 flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <h1 className="text-3xl font-black text-[var(--pos-text)]">{t('orders.title')}</h1>
          <p className="mt-1 text-sm font-medium text-[var(--pos-muted)]">{t('orders.subtitle')}</p>
        </div>
        <p className="text-sm font-bold text-[var(--pos-text)]">{format(new Date(), 'EEEE, dd MMMM yyyy')}</p>
      </header>

      <div className="mb-6 flex flex-col gap-4 xl:flex-row xl:items-center xl:justify-between">
        <div className="flex flex-wrap gap-3">
          {tabs.map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`min-h-10 rounded-lg px-5 text-sm font-bold transition ${
                activeTab === tab.id
                  ? 'bg-[var(--pos-teal)] text-white'
                  : 'bg-white text-[var(--pos-muted)] hover:text-[var(--pos-teal-dark)]'
              }`}
            >
              {tab.label} ({tab.count})
            </button>
          ))}
        </div>

        <div className="relative w-full xl:max-w-sm">
          <Search className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-[var(--pos-muted)]" />
          <Input
            type="search"
            placeholder={t('orders.search')}
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            fullWidth
            className="pos-input pl-11"
          />
        </div>
      </div>

      <div className="grid grid-cols-1 gap-5 md:grid-cols-2 2xl:grid-cols-3">
        {visibleOrders.length === 0 ? (
          <div className="pos-card-flat col-span-full py-16 text-center text-[var(--pos-muted)]">
            {t('orders.noOrders')}
          </div>
        ) : (
            visibleOrders.map((order, index) => {

            const getStyles = (status: 'completed' | 'served' | 'cancelled') => {
              switch (status) {
                case "completed":
                  return {
                    class: 'status-progress',
                    status: t('orders.inProgress'),
                    icon: <Clock size={13} />,
                    label: t('orders.cookingNow')
                  }
                case "served":
                  return {
                    class: 'status-completed',
                    status: t('orders.completed'),
                    icon: <Check size={13} />,
                    label: t('orders.servedLabel')
                  }
                case "cancelled":
                  return {
                    class: 'status-cancelled',
                    status: t('orders.cancelled'),
                    icon: <X size={13} />,
                    label: t('orders.cancelledLabel')
                  }
              }
            };

            const style = getStyles(order.status);
            // const queueTone = index % 4 === 2 ? 'is-yellow' : '';

            return (
              <article key={order.tx_id} className="pos-card-flat flex min-h-[300px] flex-col p-4 md:p-5">
                <div className="mb-4 flex items-start justify-between gap-4">
                  <div className="flex min-w-0 gap-3">
                    {/*<div className={`queue-badge ${queueTone}`}>{order.queue_number || '-'}</div>*/}
                    <div className="min-w-0">
                      <h2 className="truncate text-lg font-black text-[var(--pos-text)]">{order.queue_number ? t('orders.queue', { number: order.queue_number }) : t('orders.order')}</h2>
                      <p className="mt-1 text-xs font-bold text-[var(--pos-muted)]">{t('orders.orderNumber', { id: order.tx_id.slice(0, 6), method: order.payment_method === 'cash' ? t('orders.cash') : t('orders.transfer') })}</p>
                    </div>
                  </div>
                  <div className="text-right">
                    <span className={`status-pill ${style.class}`}>
                      {style.icon} {style.status}
                    </span>
                    <p className="mt-2 text-xs font-medium text-[var(--pos-muted)]">
                      {style.label}
                    </p>
                  </div>
                </div>

                <div className="mb-4 flex items-center justify-between border-b border-[var(--pos-border)] pb-3 text-sm font-medium text-[var(--pos-muted)]">
                  <span>{order.timestamp ? format(order.timestamp.toDate(), 'EEE, dd MMM yyyy') : '-'}</span>
                  <span>{order.timestamp ? format(order.timestamp.toDate(), 'HH:mm') : '-'}</span>
                </div>

                <table className="table-like flex-1 text-sm">
                  <thead>
                    <tr>
                      <th className="text-left">{t('common.items')}</th>
                      <th className="w-14 text-right">{t('common.qty')}</th>
                      <th className="w-20 text-right">{t('common.price')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(order.items || []).slice(0, 4).map((item, itemIndex) => (
                      <tr key={`${item.name}-${itemIndex}`}>
                        <td className="pr-3 font-semibold text-[var(--pos-text)]">{item.name}</td>
                        <td className="text-right font-medium text-[var(--pos-text)]">{item.qty}</td>
                        <td className="text-right font-medium text-[var(--pos-text)]">
                          {item.price ? `฿${(item.price * item.qty).toLocaleString()}` : '-'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>

                {(order.items?.length || 0) > 4 && (
                  <p className="mt-2 text-center text-sm font-bold text-[var(--pos-muted)]">{t('common.more', { count: (order.items?.length || 0) - 4 })}</p>
                )}

                <div className="mt-auto border-t border-[var(--pos-border)] pt-4">
                  <div className="mb-4 flex items-center justify-between">
                    <span className="font-black text-[var(--pos-text)]">{t('common.total')}</span>
                    <span className="text-xl font-black text-[var(--pos-text)]">฿{(order.net_total || 0).toLocaleString()}</span>
                  </div>
                  {order.status === 'completed' ? (
                    <div className="flex justify-between">
                      <Button
                        variant="danger"
                        className="pos-btn-danger-soft min-h-11 w-16"
                        onPress={() => handleUpdateStatus(order.tx_id, 'cancelled')}
                        isIconOnly
                      >
                        <X size={18} />
                      </Button>
                      <Button
                        variant="primary"
                        className="pos-btn-primary min-h-11 w-90"
                        onPress={() => handleUpdateStatus(order.tx_id, 'served')}
                      >
                        <Check size={18} />
                        {t('orders.servedButton')}
                      </Button>
                    </div>
                  ) : order.status === 'served' ? (
                    <Button
                      variant="secondary"
                      className="pos-btn-soft min-h-11 w-full"
                      onPress={() => handleUpdateStatus(order.tx_id, 'completed')}
                    >
                      <RotateCcw size={18} />
                      {t('orders.revert')}
                    </Button>
                  ): <></>}
                </div>
              </article>
            );
          })
        )}
      </div>
    </div>
  );
}
