import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { useTranslation } from 'react-i18next';
import { useCartStore, useShiftStore, useAuthStore, useOnlineStore } from '../stores';
import { createTransaction, getTransactionsByShift, getBranch } from '../lib/firestore';
import { buildPromptPayPayload } from '../lib/promptpay';
import { ArrowLeft, Banknote, CheckCircle2, Delete, QrCode, X } from 'lucide-react';
import { Button } from '@heroui/react';
import { QRCodeSVG } from 'qrcode.react';
import type { Transaction } from '../types';

type PaymentMethod = 'cash' | 'transfer';

type SuccessData = {
  queueNumber: string;
  netTotal: number;
  change: number;
  method: PaymentMethod;
} | null;

export default function Checkout() {
  const { t } = useTranslation();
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
  const [branchPromptpay, setBranchPromptpay] = useState('');
  const [qrPayload, setQrPayload] = useState('');
  const [showQr, setShowQr] = useState(false);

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
        setBranchWarning(t('checkout.noBranchInAccount'));
        return;
      }
      try {
        const branch = await getBranch(branchId);
        if (branch?.branch_prefix) {
          setBranchPrefix(branch.branch_prefix);
          setBranchPromptpay(branch.promptpay_no || '');
          setBranchWarning('');
        } else {
          setBranchPrefix('');
          setBranchPromptpay('');
          setBranchWarning(t('checkout.branchMismatch'));
        }
      } catch (e) {
        setBranchPrefix('');
        setBranchWarning(t('checkout.cannotLoadBranch'));
      }
    };
    fetchPrefix();
  }, [userProfile?.branch_id, t]);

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
      toast.error(t('checkout.discountExceedsTotal'));
      return;
    }
    setDiscount(amount);
    setInputValue('');
  };

  const handleFullAmount = () => {
    setInputValue(netTotal.toString());
  };

  const getQueueNumber = async (): Promise<string> => {
    let nextNum = 1;
    if (currentShift?.shift_id) {
      try {
        const txs = await getTransactionsByShift(currentShift.shift_id);
        nextNum = txs.length + 1;
      } catch (e) { /* use 1 */ }
    }
    return `${branchPrefix}-${String(nextNum).padStart(3, '0')}`;
  };

  const finalizePayment = async (method: PaymentMethod, queueNumber: string) => {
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

    try {
      setIsProcessing(true);
      await createTransaction(transactionData);

      if (!isOnline) {
        toast.warning(t('checkout.offlineOrder'));
      } else {
        toast.success(t('checkout.paymentSuccess'));
      }

      setSuccessData({ queueNumber, netTotal, change, method });
      clearCart();
    } catch (error) {
      console.error('Payment error:', error);
      toast.error(t('checkout.paymentError'));
    } finally {
      setIsProcessing(false);
    }
  };

  const handleCashPayment = async () => {
    if (receivedAmount < netTotal) {
      toast.error(t('checkout.insufficientPayment'));
      return;
    }
    if (!branchPrefix) {
      toast.error(t('checkout.noBranchNoQueue'));
      return;
    }
    const queueNumber = await getQueueNumber();
    await finalizePayment('cash', queueNumber);
  };

  const handleTransferPressed = async () => {
    if (!branchPromptpay) {
      toast.error(t('checkout.noPromptpay'));
      return;
    }
    if (!branchPrefix) {
      toast.error(t('checkout.noBranchNoQueue'));
      return;
    }
    try {
      const payload = buildPromptPayPayload(branchPromptpay, netTotal);
      setQrPayload(payload);
      setShowQr(true);
    } catch (error) {
      console.error('QR generation error:', error);
      toast.error(t('checkout.paymentError'));
    }
  };

  const handleConfirmTransfer = async () => {
    if (!branchPrefix) {
      toast.error(t('checkout.noBranchNoQueue'));
      return;
    }
    setShowQr(false);
    const queueNumber = await getQueueNumber();
    await finalizePayment('transfer', queueNumber);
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
          <h2 className="mb-2 text-lg font-bold text-[var(--pos-muted)]">{t('checkout.yourQueue')}</h2>
          <div className="mb-8 text-6xl font-black text-[var(--pos-teal)]">{successData.queueNumber}</div>
          <div className="mb-7 space-y-3 border-y border-[var(--pos-border)] py-4 text-left">
            <div className="flex justify-between text-lg">
              <span className="text-[var(--pos-muted)]">{t('checkout.paymentAmount')}</span>
              <span className="font-black">฿{successData.netTotal.toLocaleString()}</span>
            </div>
            {successData.method === 'cash' && (
              <div className="flex justify-between text-lg">
                <span className="text-[var(--pos-muted)]">{t('checkout.change')}</span>
                <span className="font-black text-emerald-600">฿{successData.change.toLocaleString()}</span>
              </div>
            )}
          </div>
          <p className="text-sm font-medium text-[var(--pos-muted)]">{t('checkout.tapToReturn')}</p>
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
              aria-label={t('checkout.back')}
            >
              <ArrowLeft size={18} />
            </Button>
            <h1 className="text-2xl font-black text-[var(--pos-text)]">{t('checkout.payment')}</h1>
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
              <span className="text-xs font-bold text-[var(--pos-muted)]">{t('checkout.orderItems', { count: totalQty })}</span>
              <span className="text-xs font-bold text-[var(--pos-muted)]">{t('checkout.subtotal')} ฿{subtotal.toLocaleString()}</span>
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
              <span className="text-sm font-bold text-red-500">{t('checkout.discount', { amount: discount.toLocaleString() })}</span>
              <span className="text-lg font-black text-[var(--pos-text)]">{t('checkout.totalAmount', { amount: netTotal.toLocaleString() })}</span>
            </div>
          </div>
        </section>

        <section className="flex h-full flex-col gap-2 overflow-hidden p-2 sm:p-3 lg:border-l lg:border-[var(--pos-border)] lg:p-4">
          <div className="flex flex-col items-center justify-center rounded-lg bg-[#f7f8f3] px-4 py-3">
            <span className="text-xs font-semibold text-[var(--pos-muted)]">{t('checkout.amountReceived')}</span>
            <span className="mt-0.5 text-4xl font-black tracking-normal text-[var(--pos-text)] sm:text-5xl">
              ฿{inputValue || '0'}
            </span>
          </div>

          <div className="grid min-h-0 flex-1 grid-cols-12 gap-1.5 sm:gap-2">
            <div className="col-span-12 grid grid-cols-5 gap-1.5 sm:gap-2">
              {[20, 50, 100, 500, 1000].map((amt) => (
                <Button
                  key={amt}
                  variant="secondary"
                  onPress={() => handleQuickAmount(amt)}
                  className="pos-btn-soft h-full w-full text-xs font-bold sm:text-sm"
                >
                  ฿{amt}
                </Button>
              ))}
            </div>

            <div className="col-span-3 grid grid-rows-2 gap-1.5 sm:gap-2">
              <Button
                variant="secondary"
                onPress={handleApplyDiscount}
                className="h-full w-full rounded-lg bg-[#fff4dc] text-xs font-bold text-[#8a5f00] sm:text-sm"
              >
                {t('checkout.useAsDiscount')}
              </Button>
              <Button
                variant="secondary"
                onPress={handleFullAmount}
                className="h-full w-full rounded-lg bg-[var(--pos-teal-soft)] text-xs font-bold text-[var(--pos-teal-dark)] sm:text-sm"
              >
                {t('checkout.fullAmount')}
              </Button>
            </div>

            <div className="col-span-9 grid min-h-0 grid-cols-3 grid-rows-4 gap-1.5 sm:gap-2">
              {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((num) => (
                <Button
                  key={num}
                  variant="ghost"
                  onPress={() => handleNumpadClick(num)}
                  className="h-full w-full rounded-lg text-2xl font-bold text-[var(--pos-text)] hover:bg-[#f7f8f3] sm:text-3xl"
                >
                  {num}
                </Button>
              ))}
              <Button
                variant="ghost"
                onPress={() => handleNumpadClick('.')}
                className="h-full w-full rounded-lg text-2xl font-bold text-[var(--pos-text)] hover:bg-[#f7f8f3] sm:text-3xl"
              >
                .
              </Button>
              <Button
                variant="ghost"
                onPress={() => handleNumpadClick('0')}
                className="h-full w-full rounded-lg text-2xl font-bold text-[var(--pos-text)] hover:bg-[#f7f8f3] sm:text-3xl"
              >
                0
              </Button>
              <Button
                variant="ghost"
                onPress={() => handleNumpadClick('back')}
                className="h-full w-full rounded-lg text-[var(--pos-text)] hover:bg-[#f7f8f3]"
                aria-label={t('checkout.deleteLastDigit')}
              >
                <Delete size={24} />
              </Button>
            </div>

            {/*{cashInsufficient && (
              <p className="col-span-12 flex items-center justify-center text-center text-xs font-semibold text-red-600">
                {t('checkout.insufficientCash', { received: receivedAmount.toLocaleString(), total: netTotal.toLocaleString() })}
              </p>
            )}*/}

            <div className="col-span-12 grid grid-cols-3 gap-1.5 sm:gap-2">
              <Button
                variant="secondary"
                onPress={() => handleNumpadClick('C')}
                className="h-full w-full rounded-lg bg-[#f7eeee] font-bold text-red-600"
              >
                {t('checkout.clear')}
              </Button>
              <Button
                variant="primary"
                onPress={handleCashPayment}
                isDisabled={isProcessing || cashInsufficient}
                className="pos-btn-primary h-full w-full rounded-lg disabled:opacity-50"
              >
                <Banknote size={20} /> {t('checkout.cash')}
              </Button>
              <Button
                variant="primary"
                onPress={handleTransferPressed}
                isDisabled={isProcessing}
                className="pos-btn-primary h-full w-full rounded-lg"
              >
                <QrCode size={20} /> {t('checkout.transfer')}
              </Button>
            </div>
          </div>
        </section>
      </div>

      {showQr && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-5">
          <div className="w-full max-w-sm rounded-2xl bg-white p-6 text-center shadow-xl">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-lg font-black text-[var(--pos-text)]">{t('checkout.scanPromptpay')}</h2>
              <Button
                variant="ghost"
                isIconOnly
                onPress={() => setShowQr(false)}
                className="min-h-8 min-w-8 rounded-lg text-[var(--pos-muted)]"
                aria-label={t('checkout.cancel')}
              >
                <X size={18} />
              </Button>
            </div>

            <div className="mx-auto mb-4 w-fit rounded-xl border border-[var(--pos-border)] bg-white p-3">
              <QRCodeSVG value={qrPayload} size={200} level="M" />
            </div>

            <p className="text-xs font-semibold text-[var(--pos-muted)]">{t('checkout.amount')}</p>
            <p className="mb-5 text-3xl font-black text-[var(--pos-text)]">฿{netTotal.toLocaleString()}</p>

            <Button
              variant="primary"
              onPress={handleConfirmTransfer}
              isDisabled={isProcessing}
              className="pos-btn-primary w-full rounded-lg"
            >
              <CheckCircle2 size={18} /> {t('checkout.completePayment')}
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
