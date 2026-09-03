import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { NumericFormat } from 'react-number-format';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { useShiftStore } from '../stores';
import { getTransactionsByShift, closeShift as closeShiftDB } from '../lib/firestore';
import { Wallet, Banknote, CreditCard, Receipt, TrendingDown, TrendingUp, Calculator, X, Power, type LucideIcon } from 'lucide-react';
import {
  Button,
  Card, CardContent, CardHeader, Separator,
  Modal, ModalBackdrop, ModalContainer, ModalDialog, ModalHeader, ModalHeading, ModalBody, ModalFooter,
} from '@heroui/react';

interface Transaction {
  tx_id: string;
  status: 'completed' | 'served' | 'cancelled';
  payment_method: 'cash' | 'transfer';
  net_total?: number;
  discount?: number;
}

export default function Summary() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { currentShift, clearShift } = useShiftStore();
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [actualCash, setActualCash] = useState<string>('');
  const [loading, setLoading] = useState<boolean>(true);
  const [showCloseModal, setShowCloseModal] = useState<boolean>(false);

  useEffect(() => {
    const fetchTransactions = async () => {
      if (!currentShift?.shift_id) {
        setLoading(false);
        return;
      }

      try {
        const data = await getTransactionsByShift(currentShift.shift_id);
        setTransactions(data as Transaction[]);
      } catch (error) {
        console.error('Error fetching transactions:', error);
      } finally {
        setLoading(false);
      }
    };

    fetchTransactions();
  }, [currentShift]);

  const handleCloseShift = async () => {
    try {
      if (currentShift?.shift_id) {
        await closeShiftDB(currentShift.shift_id);
      }
      clearShift();
      setShowCloseModal(false);
      toast.success(t('summary.storeClosed'));
      navigate('/summary');
    } catch (err) {
      toast.error(t('summary.closeError'));
    }
  };

  if (!currentShift) {
    return (
      <div className="flex h-full min-h-[500px] items-center justify-center bg-[#f3f4ef] p-6">
        <div className="p-8 text-center">
          <h2 className="text-2xl font-black text-[var(--pos-muted)]">{t('summary.storeClosed')}</h2>
          <p className="mt-2 text-[var(--pos-muted)]">{t('summary.openStoreToRecord')}</p>
        </div>
      </div>
    );
  }

  if (loading) {
    return (
      <div className="flex h-full min-h-[500px] items-center justify-center bg-[#f3f4ef]">
        <div className="text-xl font-bold text-[var(--pos-muted)]">{t('common.loading')}</div>
      </div>
    );
  }

  const startingCash = currentShift.starting_cash || 0;
  const validTx = transactions.filter(t => t.status !== 'cancelled');

  const cashSales = validTx
    .filter(t => t.payment_method === 'cash')
    .reduce((sum, t) => sum + (t.net_total || 0), 0);

  const transferSales = validTx
    .filter(t => t.payment_method === 'transfer')
    .reduce((sum, t) => sum + (t.net_total || 0), 0);

  const totalDiscounts = validTx
    .reduce((sum, t) => sum + (t.discount || 0), 0);

  const netSales = cashSales + transferSales;
  const billsCount = validTx.length;

  const systemCalculatedCash = startingCash + cashSales;

  const parsedActualCash = actualCash !== '' ? parseFloat(actualCash) : 0;
  const cashDifference = parsedActualCash - systemCalculatedCash;
  const ownerTransferAmount = Math.max(0, parsedActualCash - startingCash);

  const StatCard = ({ icon: Icon, title, value, colorClass }: { icon: LucideIcon, title: string, value: number, colorClass: string }) => (
    <Card className="pos-card-flat">
      <CardContent className="flex flex-row items-center p-4">
        <div className={`mr-4 grid h-12 w-12 place-items-center rounded-lg ${colorClass}`}>
          <Icon size={24} />
        </div>
        <div>
          <p className="mb-1 text-sm font-bold text-[var(--pos-muted)]">{title}</p>
          <p className="text-xl font-black text-[var(--pos-text)]">
            {new Intl.NumberFormat('th-TH', { minimumFractionDigits: 0 }).format(value)}
          </p>
        </div>
      </CardContent>
    </Card>
  );

  return (
    <>
    <div className="min-h-full overflow-y-auto bg-[#f3f4ef] p-5 pb-10 lg:p-8">
      <header className="mb-6 flex items-start justify-between">
        <div>
          <h1 className="text-3xl font-black text-[var(--pos-text)]">{t('summary.title')}</h1>
          <p className="mt-1 text-sm font-medium text-[var(--pos-muted)]">{t('summary.subtitle')}</p>
        </div>
        <Button
          variant="danger"
          className="min-h-11 text-white"
          onPress={() => setShowCloseModal(true)}
        >
          <Power size={16} /> {t('summary.closeShift')}
        </Button>
      </header>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 mb-8">
        <StatCard
          icon={Wallet}
          title={t('summary.startingChange')}
          value={startingCash}
          colorClass="bg-[#eef1eb] text-[var(--pos-muted)]"
        />
        <StatCard
          icon={Banknote}
          title={t('summary.cashSales')}
          value={cashSales}
          colorClass="bg-[#e6f8ea] text-emerald-700"
        />
        <StatCard
          icon={CreditCard}
          title={t('summary.transferSales')}
          value={transferSales}
          colorClass="bg-[var(--pos-teal-soft)] text-[var(--pos-teal)]"
        />
        <StatCard
          icon={TrendingDown}
          title={t('summary.totalDiscounts')}
          value={totalDiscounts}
          colorClass="bg-red-50 text-red-600"
        />
        <StatCard
          icon={TrendingUp}
          title={t('summary.totalSales')}
          value={netSales}
          colorClass="bg-[var(--pos-yellow-soft)] text-[#856000]"
        />
        <StatCard
          icon={Receipt}
          title={t('summary.billCount')}
          value={billsCount}
          colorClass="bg-[#eef1fb] text-[#4057a8]"
        />
      </div>

      <Card className="pos-card-flat overflow-hidden">
        <CardHeader className="flex items-center border-b border-[var(--pos-border)] bg-white p-4 font-black text-[var(--pos-text)]">
          <Calculator className="mr-2" size={20} />
          {t('summary.calculateDrawerCash')}
        </CardHeader>

        <CardContent className="p-4 lg:p-6">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 lg:gap-8">
            <div className="space-y-4 lg:space-y-6">
              <div>
                <label className="block text-sm font-medium text-default-700 mb-2">
                  {t('summary.systemCalculated')}
                </label>
                <div className="rounded-lg border border-[var(--pos-border)] bg-[#f7f8f3] p-3 text-2xl font-black text-[var(--pos-text)]">
                  ฿ {new Intl.NumberFormat('th-TH', { minimumFractionDigits: 2 }).format(systemCalculatedCash)}
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-default-700 mb-2">
                  {t('summary.enterActualCash')}
                </label>
                <NumericFormat
                  value={actualCash}
                  onValueChange={(values) => {
                    setActualCash(values.value);
                  }}
                  thousandSeparator=","
                  prefix="฿ "
                  placeholder="฿ 0"
                  allowNegative={false}
                  className="pos-input w-full p-3 text-2xl font-black text-[var(--pos-teal)]"
                />
              </div>
            </div>

            <div className="space-y-4 lg:space-y-6 rounded-lg border border-[var(--pos-border)] bg-[#f7f8f3] p-4 lg:p-6">
              <div>
                <p className="mb-2 text-sm font-bold text-[var(--pos-muted)]">{t('summary.difference')}</p>
                <div className={`text-2xl font-bold flex items-center ${
                  cashDifference > 0 ? 'text-emerald-600' : cashDifference < 0 ? 'text-red-600' : 'text-[var(--pos-text)]'
                }`}>
                  {cashDifference > 0 ? '+' : ''}
                  ฿ {new Intl.NumberFormat('th-TH', { minimumFractionDigits: 2 }).format(cashDifference)}
                </div>
                {cashDifference < 0 && (
                  <p className="mt-1 text-sm font-bold text-red-500">{t('summary.cashShort')}</p>
                )}
                {cashDifference > 0 && (
                  <p className="mt-1 text-sm font-bold text-emerald-600">{t('summary.cashOver')}</p>
                )}
              </div>

              <Separator />

              <div>
                <p className="mb-2 text-sm font-bold text-[var(--pos-muted)]">{t('summary.amountToTransfer')}</p>
                <p className="mb-2 text-xs text-[var(--pos-muted)]">{t('summary.transferSubtitle')}</p>
                <div className="text-3xl font-black text-[#926a00]">
                  ฿ {new Intl.NumberFormat('th-TH', { minimumFractionDigits: 2 }).format(ownerTransferAmount)}
                </div>
              </div>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>

      {showCloseModal && (
      <Modal isOpen onOpenChange={setShowCloseModal}>
        <ModalBackdrop />
        <ModalContainer placement="center">
          <ModalDialog>
            <ModalHeader className="d-flex flex-row justify-between">
              <ModalHeading>{t('summary.confirmCloseShift')}</ModalHeading>
              <Button isIconOnly variant="ghost" size="sm" onPress={() => setShowCloseModal(false)}>
                <X size={18} />
              </Button>
            </ModalHeader>
            <ModalBody>
              <p className="text-gray-600">{t('summary.closeShiftMessage')}</p>
            </ModalBody>
            <ModalFooter>
              <Button variant="secondary" onPress={() => setShowCloseModal(false)}>
                {t('common.cancel')}
              </Button>
              <Button variant="danger" className="text-white" onPress={handleCloseShift}>
                {t('summary.confirmClose')}
              </Button>
            </ModalFooter>
          </ModalDialog>
        </ModalContainer>
      </Modal>
      )}
    </>
  );
}
