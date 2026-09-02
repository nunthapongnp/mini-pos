import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { useCartStore, useShiftStore, useAuthStore, useOnlineStore } from '../stores';
import { createTransaction, getTransactionsByShift, getBranch } from '../lib/firestore';
import { ArrowLeft, Banknote, CheckCircle2, Delete, QrCode } from 'lucide-react';
import { Button } from '@heroui/react';
import type { Transaction } from '../types';

type PaymentMethod = 'cash' | 'transfer';

type SuccessData = {
  queueNumber: string;
  netTotal: number;
  change: number;
  method: PaymentMethod;
} | null;

export default function Checkout() {
  const navigate = useNavigate();
  const { items, getSubtotal, clearCart } = useCartStore();
  const { currentShift } = useShiftStore();
  const { userProfile } = useAuthStore();
  const isOnline = useOnlineStore((state) => state.isOnline);

  const [inputValue, setInputValue] = useState('');
  const [discount, setDiscount] = useState(0);
  const [successData, setSuccessData] = useState<SuccessData>(null);
  const [isProcessing, setIsProcessing] = useState(false);
  const [branchPrefix, setBranchPrefix] = useState('');
  const [branchWarning, setBranchWarning] = useState('');

  useEffect(() => {
    if (items.length === 0 && !successData) {
      navigate('/pos');
    }
  }, [items, navigate, successData]);

  useEffect(() => {
    const fetchPrefix = async () => {
      const branchId = userProfile?.branch_id;
      if (!branchId) {
        setBranchPrefix('');
        setBranchWarning('ไม่พบข้อมูลสาขาในบัญชีของคุณ กรุณาตรวจสอบการตั้งค่า');
        return;
      }
      try {
        const branch = await getBranch(branchId);
        if (branch?.branch_prefix) {
          setBranchPrefix(branch.branch_prefix);
          setBranchWarning('');
        } else {
          setBranchPrefix('');
          setBranchWarning('ไม่พบสาขาที่เชื่อมกับบัญชีของคุณ กรุณาตรวจสอบการตั้งค่า');
        }
      } catch (e) {
        setBranchPrefix('');
        setBranchWarning('ไม่สามารถโหลดข้อมูลสาขาได้');
      }
    };
    fetchPrefix();
  }, [userProfile?.branch_id]);

  const subtotal = getSubtotal();
  const netTotal = Math.max(0, subtotal - discount);
  const receivedAmount = inputValue ? parseFloat(inputValue) || 0 : 0;
  const change = Math.max(0, receivedAmount - netTotal);
  const totalQty = items.reduce((acc, item) => acc + item.qty, 0);
  const cashInsufficient = receivedAmount > 0 && receivedAmount < netTotal;

  const handleNumpadClick = (val: string) => {
    if (val === 'C') {
      setInputValue('');
      return;
    }

    if (val === 'back') {
      setInputValue((prev) => prev.slice(0, -1));
      return;
    }

    if (val === '.') {
      setInputValue((prev) => prev.includes('.') ? prev : `${prev || '0'}.`);
      return;
    }

    setInputValue((prev) => {
      const next = `${prev}${val}`;
      return next.replace(/^0+(?=\d)/, '');
    });
  };

  const handleQuickAmount = (amount: number) => {
    const current = inputValue ? parseFloat(inputValue) || 0 : 0;
    setInputValue((current + amount).toString());
  };

  const handleApplyDiscount = () => {
    const amount = parseFloat(inputValue || '0');
    if (amount > subtotal) {
      toast.error('ส่วนลดมากกว่ายอดรวม');
      return;
    }
    setDiscount(amount);
    setInputValue('');
  };

  const handleFullAmount = () => {
    setInputValue(netTotal.toString());
  };

  const handlePayment = async (method: PaymentMethod) => {
    if (receivedAmount < netTotal && method === 'cash') {
      toast.error('เงินรับมาไม่พอ');
      return;
    }

    if (!branchPrefix) {
      toast.error('ไม่พบข้อมูลสาขา ไม่สามารถสร้างคิวได้');
      return;
    }

    try {
      setIsProcessing(true);

      let nextNum = 1;
      if (currentShift?.shift_id) {
        try {
          const txs = await getTransactionsByShift(currentShift.shift_id);
          nextNum = txs.length + 1;
        } catch (e) { /* use 1 */ }
      }
      const queueNumber = `${branchPrefix}-${String(nextNum).padStart(3, '0')}`;

      const transactionData: Omit<Transaction, 'tx_id'> = {
        items: items.map(i => ({ menu_id: i.menu_id, name: i.name, qty: i.qty, price: i.price })),
        subtotal,
        discount,
        net_total: netTotal,
        payment_method: method,
        queue_number: queueNumber,
        shift_id: currentShift?.shift_id || null,
        branch_id: userProfile?.branch_id || null,
        status: 'completed',
      };

      await createTransaction(transactionData);

      if (!isOnline) {
        toast.warning('ออฟไลน์: กรุณาสั่งอาหารด้วยปากเปล่า');
      } else {
        toast.success('ชำระเงินสำเร็จ');
      }

      setSuccessData({ queueNumber, netTotal, change, method });
      clearCart();
    } catch (error) {
      console.error('Payment error:', error);
      toast.error('เกิดข้อผิดพลาดในการชำระเงิน');
    } finally {
      setIsProcessing(false);
    }
  };

  if (successData) {
    return (
      <div
        className="fixed inset-0 z-50 flex cursor-pointer flex-col items-center justify-center bg-[var(--pos-teal)] p-5 text-white"
        onClick={() => navigate('/pos')}
      >
        <div className="pos-card w-full max-w-sm p-8 text-center text-[var(--pos-text)]">
          <div className="mx-auto mb-6 grid h-20 w-20 place-items-center rounded-full bg-[#d9fae6] text-emerald-600">
            <CheckCircle2 size={42} />
          </div>
          <h2 className="mb-2 text-lg font-bold text-[var(--pos-muted)]">คิวของคุณ</h2>
          <div className="mb-8 text-6xl font-black text-[var(--pos-teal)]">{successData.queueNumber}</div>
          <div className="mb-7 space-y-3 border-y border-[var(--pos-border)] py-4 text-left">
            <div className="flex justify-between text-lg">
              <span className="text-[var(--pos-muted)]">ยอดชำระ</span>
              <span className="font-black">฿{successData.netTotal.toLocaleString()}</span>
            </div>
            {successData.method === 'cash' && (
              <div className="flex justify-between text-lg">
                <span className="text-[var(--pos-muted)]">เงินทอน</span>
                <span className="font-black text-emerald-600">฿{successData.change.toLocaleString()}</span>
              </div>
            )}
          </div>
          <p className="text-sm font-medium text-[var(--pos-muted)]">แตะที่ใดก็ได้เพื่อกลับหน้าขาย</p>
        </div>
      </div>
    );
  }

  return (
    <div className="flex h-full w-full bg-[#e9ece4]">
      <div className="grid h-full w-full grid-cols-1 lg:grid-cols-[3fr_7fr]">
        <section className="flex h-full flex-col overflow-y-auto bg-white p-3 lg:p-4 md:p-5">
          <div className="flex items-center gap-3">
            <Button
              variant="ghost"
              isIconOnly
              onPress={() => navigate('/pos')}
              className="min-h-8 min-w-8 rounded-lg text-[var(--pos-muted)]"
              aria-label="กลับ"
            >
              <ArrowLeft size={18} />
            </Button>
            <h1 className="text-2xl font-black text-[var(--pos-text)]">Payment</h1>
            <span className="queue-badge ml-auto">
              {branchPrefix ? branchPrefix : '—'}
            </span>
          </div>

          {branchWarning && (
            <p className="mt-2 rounded-lg bg-[#fff4dc] px-3 py-2 text-xs font-semibold text-[#8a5f00]">
              {branchWarning}
            </p>
          )}

          <div className="mt-4 rounded-lg bg-[#f7f8f3] p-3">
            <div className="mb-2 flex items-center justify-between">
              <span className="text-xs font-bold text-[var(--pos-muted)]">Order / {totalQty} items</span>
              <span className="text-xs font-bold text-[var(--pos-muted)]"> subtotal ฿{subtotal.toLocaleString()}</span>
            </div>
            <div className="max-h-40 space-y-2 overflow-y-auto">
              {items.map((item) => (
                <div key={item.menu_id} className="flex items-center justify-between text-sm text-[var(--pos-text)]">
                  <span className="truncate font-semibold">{item.name}</span>
                  <span className="ml-2 shrink-0 font-bold">{item.qty}x ฿{(item.price * item.qty).toLocaleString()}</span>
                </div>
              ))}
            </div>
            <div className="mt-2 flex items-center justify-between border-t border-[var(--pos-border)] pt-2">
              <span className="text-sm font-bold text-red-500">Discount -฿{discount.toLocaleString()}</span>
              <span className="text-lg font-black text-[var(--pos-text)]">Total ฿{netTotal.toLocaleString()}</span>
            </div>
          </div>
        </section>

        <section className="flex h-full flex-col bg-white p-3 lg:p-4 md:p-5 lg:border-l lg:border-[var(--pos-border)]">
          <div className="mb-3 text-center">
            <div className="text-xs font-semibold text-[var(--pos-muted)]">Amount received</div>
            <div className="mt-1 text-4xl font-black tracking-normal text-[var(--pos-text)]">
              ฿{inputValue || '0'}
            </div>
          </div>

          <div className="grid grid-cols-4 gap-2">
            {[20, 50, 100, 500, 1000].map((amt) => (
              <Button
                key={amt}
                variant="secondary"
                onPress={() => handleQuickAmount(amt)}
                className="pos-btn-soft min-h-9 text-xs"
              >
                ฿{amt}
              </Button>
            ))}
          </div>

          <div className="mt-2 grid grid-cols-2 gap-2">
            <Button
              variant="secondary"
              onPress={handleApplyDiscount}
              className="min-h-9 rounded-lg bg-[#fff4dc] text-xs font-bold text-[#8a5f00]"
            >
              ใช้เป็นส่วนลด
            </Button>
            <Button
              variant="secondary"
              onPress={handleFullAmount}
              className="min-h-9 rounded-lg bg-[var(--pos-teal-soft)] text-xs font-bold text-[var(--pos-teal-dark)]"
            >
              เต็มจำนวน
            </Button>
          </div>

          <div className="mt-3 grid flex-1 grid-cols-3 grid-rows-4 gap-2">
            {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((num) => (
              <Button
                key={num}
                variant="ghost"
                onPress={() => handleNumpadClick(num)}
                className="w-full rounded-lg text-2xl font-medium text-[var(--pos-text)] hover:bg-[#f7f8f3]"
              >
                {num}
              </Button>
            ))}
            <Button
              variant="ghost"
              onPress={() => handleNumpadClick('.')}
              className="w-full rounded-lg text-2xl font-medium text-[var(--pos-text)] hover:bg-[#f7f8f3]"
            >
              .
            </Button>
            <Button
              variant="ghost"
              onPress={() => handleNumpadClick('0')}
              className="w-full rounded-lg text-2xl font-medium text-[var(--pos-text)] hover:bg-[#f7f8f3]"
            >
              0
            </Button>
            <Button
              variant="ghost"
              onPress={() => handleNumpadClick('back')}
              className="w-full rounded-lg text-[var(--pos-text)] hover:bg-[#f7f8f3]"
              aria-label="ลบตัวเลขล่าสุด"
            >
              <Delete size={22} />
            </Button>
          </div>

          {cashInsufficient && (
            <p className="mb-2 text-center text-xs font-semibold text-red-600">
              เงินรับมาไม่พอ ฿{receivedAmount.toLocaleString()} / ฿{netTotal.toLocaleString()}
            </p>
          )}

          <div className="mt-3 grid grid-cols-3 gap-2">
            <Button
              variant="secondary"
              onPress={() => handleNumpadClick('C')}
              className="min-h-11 w-full rounded-lg bg-[#f7eeee] font-bold text-red-600"
            >
              Clear
            </Button>
            <Button
              variant="primary"
              onPress={() => handlePayment('cash')}
              isDisabled={isProcessing || cashInsufficient}
              className="pos-btn-primary min-h-11 w-full text-sm disabled:opacity-50"
            >
              <Banknote size={16} /> Cash
            </Button>
            <Button
              variant="primary"
              onPress={() => handlePayment('transfer')}
              isDisabled={isProcessing}
              className="pos-btn-primary min-h-11 w-full text-sm"
            >
              <QrCode size={16} /> Transfer
            </Button>
          </div>
        </section>
      </div>
    </div>
  );
}
