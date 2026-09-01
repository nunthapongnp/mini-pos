import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { useCartStore, useShiftStore, useAuthStore, useOnlineStore } from '../stores';
import { createTransaction, getTransactionsByShift, getBranches } from '../lib/firestore';
import { ArrowLeft, Banknote, CheckCircle2, Delete, QrCode, X } from 'lucide-react';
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
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('cash');
  const [successData, setSuccessData] = useState<SuccessData>(null);
  const [isProcessing, setIsProcessing] = useState(false);
  const [branchPrefix, setBranchPrefix] = useState('A');

  useEffect(() => {
    if (items.length === 0 && !successData) {
      navigate('/pos');
    }
  }, [items, navigate, successData]);

  useEffect(() => {
    const fetchPrefix = async () => {
      try {
        const branches = await getBranches();
        const branch = branches.find(b => b.branch_id === userProfile?.branch_id);
        if (branch?.branch_prefix) setBranchPrefix(branch.branch_prefix);
      } catch (e) { /* use default */ }
    };
    fetchPrefix();
  }, [userProfile?.branch_id]);

  const subtotal = getSubtotal();
  const netTotal = Math.max(0, subtotal - discount);
  const receivedAmount = inputValue ? parseFloat(inputValue) || 0 : 0;
  const change = Math.max(0, receivedAmount - netTotal);
  const totalQty = items.reduce((acc, item) => acc + item.qty, 0);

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

    setInputValue((prev) => `${prev}${val}`);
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
    <div className="flex min-h-full items-center justify-center bg-[#e9ece4] p-4 lg:p-8">
      <div className="pos-card relative grid w-full max-w-5xl grid-cols-1 overflow-hidden lg:grid-cols-[1fr_0.95fr]">
        <Button
          variant="ghost"
          isIconOnly
          onPress={() => navigate('/pos')}
          className="absolute right-5 top-5 z-10 min-h-9 min-w-9 rounded-full bg-[#f4f5f0] text-[var(--pos-muted)]"
          aria-label="ปิดหน้าชำระเงิน"
        >
          <X size={18} />
        </Button>

        <section className="bg-white p-6 md:p-8">
          <Button
            variant="ghost"
            onPress={() => navigate('/pos')}
            className="mb-6 rounded-lg px-0 text-[var(--pos-muted)]"
          >
            <ArrowLeft size={18} /> กลับ
          </Button>

          <h1 className="mb-7 text-3xl font-black text-[var(--pos-text)]">Payment</h1>

          <div className="mb-6 flex items-center gap-3">
            <span className="queue-badge">{branchPrefix}</span>
            <div>
              <p className="font-black text-[var(--pos-text)]">Customer Info</p>
              <p className="text-sm font-medium text-[var(--pos-muted)]">Order draft / {totalQty} items</p>
            </div>
          </div>

          <div className="relative rounded-lg bg-[#f7f8f3] p-5">
            <h2 className="mb-4 text-lg font-black text-[var(--pos-text)]">Transaction Details</h2>
            <div className="space-y-4">
              {items.map((item) => (
                <div key={item.menu_id} className="grid grid-cols-[1fr_auto] gap-4 text-[var(--pos-text)]">
                  <div>
                    <p className="font-semibold leading-snug">{item.name}</p>
                    <p className="mt-1 text-sm font-medium text-[var(--pos-muted)]">฿{item.price.toLocaleString()}</p>
                  </div>
                  <div className="text-right font-black">
                    <p>{item.qty}x</p>
                    <p className="mt-1">฿{(item.price * item.qty).toLocaleString()}</p>
                  </div>
                </div>
              ))}
            </div>

            <div className="mt-6 space-y-3 border-t border-[var(--pos-border)] pt-5">
              <div className="flex items-center justify-between text-[var(--pos-muted)]">
                <span>Items ({totalQty})</span>
                <span>฿{subtotal.toLocaleString()}</span>
              </div>
              <div className="flex items-center justify-between text-red-500">
                <span>Discount</span>
                <span>- ฿{discount.toLocaleString()}</span>
              </div>
              <div className="flex items-center justify-between pt-2 text-xl font-black text-[var(--pos-text)]">
                <span>Total</span>
                <span>฿{netTotal.toLocaleString()}</span>
              </div>
            </div>
          </div>
        </section>

        <section className="bg-white p-6 md:p-8 lg:border-l lg:border-[var(--pos-border)]">
          <div className="mb-6">
            <p className="mb-3 font-black text-[var(--pos-text)]">Select a payment method</p>
            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => setPaymentMethod('cash')}
                className={`flex min-h-12 items-center justify-center gap-2 rounded-lg border px-4 font-bold ${
                  paymentMethod === 'cash'
                    ? 'border-[var(--pos-teal)] bg-[var(--pos-teal-soft)] text-[var(--pos-teal-dark)]'
                    : 'border-[var(--pos-border)] bg-white text-[var(--pos-muted)]'
                }`}
              >
                <Banknote size={18} /> Cash
              </button>
              <button
                type="button"
                onClick={() => setPaymentMethod('transfer')}
                className={`flex min-h-12 items-center justify-center gap-2 rounded-lg border px-4 font-bold ${
                  paymentMethod === 'transfer'
                    ? 'border-[var(--pos-teal)] bg-[var(--pos-teal-soft)] text-[var(--pos-teal-dark)]'
                    : 'border-[var(--pos-border)] bg-white text-[var(--pos-muted)]'
                }`}
              >
                <QrCode size={18} /> Transfer
              </button>
            </div>
          </div>

          <div className="mb-5 text-center">
            <div className="text-sm font-semibold text-[var(--pos-muted)]">Amount received</div>
            <div className="mt-2 text-5xl font-black tracking-normal text-[var(--pos-text)]">
              ฿{inputValue || '0'}
            </div>
            {paymentMethod === 'cash' && (
              <p className="mt-2 text-sm font-semibold text-[var(--pos-muted)]">Change: ฿{change.toLocaleString()}</p>
            )}
          </div>

          <div className="mb-5 grid grid-cols-4 gap-3">
            {[20, 50, 100, 500].map((amt) => (
              <Button
                key={amt}
                variant="secondary"
                onPress={() => handleQuickAmount(amt)}
                className="pos-btn-soft min-h-11"
              >
                ฿{amt}
              </Button>
            ))}
          </div>

          <div className="mb-5 grid grid-cols-2 gap-3">
            <Button
              variant="secondary"
              onPress={handleApplyDiscount}
              className="min-h-11 rounded-lg bg-[#fff4dc] font-bold text-[#8a5f00]"
            >
              ใช้เป็นส่วนลด
            </Button>
            <Button
              variant="secondary"
              onPress={handleFullAmount}
              className="min-h-11 rounded-lg bg-[var(--pos-teal-soft)] font-bold text-[var(--pos-teal-dark)]"
            >
              เต็มจำนวน
            </Button>
          </div>

          <div className="grid grid-cols-3 gap-3">
            {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((num) => (
              <Button
                key={num}
                variant="ghost"
                onPress={() => handleNumpadClick(num)}
                className="min-h-16 rounded-lg text-3xl font-medium text-[var(--pos-text)] hover:bg-[#f7f8f3]"
              >
                {num}
              </Button>
            ))}
            <Button
              variant="ghost"
              onPress={() => handleNumpadClick('.')}
              className="min-h-16 rounded-lg text-3xl font-medium text-[var(--pos-text)] hover:bg-[#f7f8f3]"
            >
              .
            </Button>
            <Button
              variant="ghost"
              onPress={() => handleNumpadClick('0')}
              className="min-h-16 rounded-lg text-3xl font-medium text-[var(--pos-text)] hover:bg-[#f7f8f3]"
            >
              0
            </Button>
            <Button
              variant="ghost"
              onPress={() => handleNumpadClick('back')}
              className="min-h-16 rounded-lg text-[var(--pos-text)] hover:bg-[#f7f8f3]"
              aria-label="ลบตัวเลขล่าสุด"
            >
              <Delete size={25} />
            </Button>
          </div>

          <div className="mt-6 grid grid-cols-[1fr_2fr] gap-3">
            <Button
              variant="secondary"
              onPress={() => handleNumpadClick('C')}
              className="min-h-14 rounded-lg bg-[#f7eeee] font-bold text-red-600"
            >
              Clear
            </Button>
            <Button
              variant="primary"
              onPress={() => handlePayment(paymentMethod)}
              isDisabled={isProcessing}
              className="pos-btn-primary min-h-14 text-base"
            >
              {isProcessing ? 'Processing...' : 'Pay Now'}
            </Button>
          </div>
        </section>
      </div>
    </div>
  );
}
