import { useState, useEffect } from 'react';
import { useForm, Controller } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import * as z from 'zod';
import { toast } from 'sonner';
import { useTranslation } from 'react-i18next';
import { Trash2, MapPin, Tag, FileText, Plus, X } from 'lucide-react';
import PosSelect from '../components/layout/PosSelect';
import { format, startOfDay, endOfDay, parseISO } from 'date-fns';
import {
  Button,
  Card,
  CardContent,
  TextArea,
  NumberField,
  Chip,
  Spinner,
  Modal,
  ModalBackdrop,
  ModalContainer,
  ModalDialog,
  ModalHeader,
  ModalHeading,
  ModalBody,
  ModalFooter
} from '@heroui/react';
import HeroDatePicker from '../components/layout/HeroDatePicker';
import type { Branch, Expense } from '../types';
import { getBranches, getExpensesByBranch, addExpense, deleteExpense } from '../lib/firestore';

type FormInput = z.input<ReturnType<typeof buildExpenseSchema>>;
type FormValues = z.output<ReturnType<typeof buildExpenseSchema>>;

function buildExpenseSchema(t: (k: string) => string) {
  return z.object({
    expense_date: z.string().min(1, t('expenses.selectDate')),
    category_type: z.string().min(1, t('expenses.selectCategory')),
    amount: z.coerce
      .number({ message: t('expenses.invalidAmount') })
      .positive(t('expenses.amountPositive')),
    note: z.string().optional(),
    branch_id: z.string().min(1, t('expenses.selectBranch')),
  });
}

const CATEGORY_COLORS: Record<string, 'danger' | 'warning' | 'accent' | 'default'> = {
  fixed: 'danger',
  recurring: 'warning',
  people: 'accent',
};

export default function Expenses() {
  const { t } = useTranslation();
  const [branches, setBranches] = useState<Branch[]>([]);
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [loading, setLoading] = useState(false);

  // Filters
  const [filterBranch, setFilterBranch] = useState('all');
  const [filterDate, setFilterDate] = useState(format(new Date(), 'yyyy-MM-dd'));
  const [isFormOpen, setIsFormOpen] = useState(false);

  const CATEGORIES = [
    { value: 'fixed', label: t('expenses.categoryFixed') },
    { value: 'recurring', label: t('expenses.categoryRecurring') },
    { value: 'people', label: t('expenses.categoryPeople') }
  ];

  const expenseSchema = buildExpenseSchema(t);

  const { control, register, handleSubmit, reset, formState: { errors, isSubmitting } } = useForm<FormInput, unknown, FormValues>({
    resolver: zodResolver(expenseSchema),
    defaultValues: {
      expense_date: format(new Date(), 'yyyy-MM-dd'),
      category_type: 'fixed',
      amount: '',
      note: '',
      branch_id: ''
    }
  });

  useEffect(() => {
    const fetchBranches = async () => {
      try {
        const data = await getBranches();
        setBranches(data || []);
      } catch (error) {
        toast.error(t('expenses.cannotFetchBranches'));
      }
    };
    fetchBranches();
  }, [t]);

  const fetchExpenses = async () => {
    setLoading(true);
    try {
      let allExpenses: Expense[] = [];
      const branchIds = filterBranch === 'all'
        ? branches.map(b => b.branch_id)
        : [filterBranch];

      const start = filterDate ? startOfDay(parseISO(filterDate)) : startOfDay(new Date(2000,0,1));
      const end = filterDate ? endOfDay(parseISO(filterDate)) : endOfDay(new Date(2100,0,1));

      for (const branchId of branchIds) {
        if (!branchId) continue;
        const exps = await getExpensesByBranch(branchId, start, end);
        allExpenses = [...allExpenses, ...(exps || [])];
      }

      setExpenses(allExpenses);
    } catch (error) {
      toast.error(t('expenses.cannotFetchExpenses'));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (branches.length > 0) {
      fetchExpenses();
    }
  }, [filterBranch, filterDate, branches]);

  const onSubmit = async (data: FormValues) => {
    try {
      await addExpense({
        ...data,
        expense_date: parseISO(data.expense_date)
      });
      toast.success(t('expenses.saved'));
      reset({ ...data, amount: '', note: '' });
      setIsFormOpen(false);
      fetchExpenses();
    } catch (error) {
      toast.error(t('expenses.saveError'));
    }
  };

  const handleDelete = async (id: string) => {
    if (window.confirm(t('expenses.confirmDelete'))) {
      try {
        await deleteExpense(id);
        toast.success(t('expenses.deleted'));
        setExpenses(prev => prev.filter(e => e.expense_id !== id));
      } catch (error) {
        toast.error(t('expenses.deleteError'));
      }
    }
  };

  const getCategoryLabel = (val: string) => CATEGORIES.find(c => c.value === val)?.label || val;

  return (
    <div className="min-h-full space-y-6 bg-[#f3f4ef] p-5 lg:p-8">
      <header>
        <h1 className="text-3xl font-black text-[var(--pos-text)]">{t('expenses.title')}</h1>
        <p className="mt-1 text-sm font-medium text-[var(--pos-muted)]">{t('expenses.subtitle')}</p>
      </header>

      <div className="flex flex-col gap-6">
        {/* List Section */}
        <Card className="pos-card-flat p-5">
          <CardContent className="p-0">
            <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center mb-4 gap-4">
              <h2 className="text-lg font-black text-[var(--pos-text)]">{t('expenses.history')}</h2>

              <div className="flex flex-wrap items-center gap-2">
                <PosSelect
                  value={filterBranch}
                  onChange={setFilterBranch}
                  placeholder={t('expenses.allBranches')}
                  className="min-w-[130px]"
                  options={[
                    { value: 'all', label: t('expenses.allBranches') },
                    ...branches.map(b => ({ value: b.branch_id, label: b.name }))
                  ]}
                />

                <HeroDatePicker
                  value={filterDate}
                  onChange={setFilterDate}
                  className="min-w-[140px]"
                  placeholder={t('expenses.selectDateFilter')}
                />
                {filterDate && (
                  <button
                    onClick={() => setFilterDate('')}
                    className="text-sm font-bold text-[var(--pos-muted)] hover:text-[var(--pos-teal)]"
                  >
                    {t('expenses.clear')}
                  </button>
                )}
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="table-like text-left">
                <thead>
                  <tr>
                    <th className="px-4">{t('common.date')}</th>
                    <th className="px-4">{t('common.branch')}</th>
                    <th className="px-4">{t('common.category')}</th>
                    <th className="px-4">{t('common.details')}</th>
                    <th className="px-4 text-right">{t('common.amount')}</th>
                    <th className="px-4 text-center">{t('common.manage')}</th>
                  </tr>
                </thead>
                <tbody>
                  {loading ? (
                    <tr><td colSpan={6} className="text-center py-8"><Spinner size="lg" color="current" /></td></tr>
                  ) : expenses.length > 0 ? (
                    expenses.map(exp => {
                      const branch = branches.find(b => b.branch_id === exp.branch_id);
                      return (
                        <tr key={exp.expense_id} className="border-b border-gray-100 hover:bg-gray-50 transition-colors">
                          <td className="px-4 text-sm text-[var(--pos-muted)]">
                            {exp.expense_date && 'toDate' in exp.expense_date ? format(exp.expense_date.toDate(), 'dd/MM/yyyy') : '-'}
                          </td>
                          <td className="px-4 text-sm font-bold text-[var(--pos-text)]">
                            {branch ? branch.name : t('expenses.unknown')}
                          </td>
                          <td className="px-4">
                            <Chip color={CATEGORY_COLORS[exp.category_type] ?? 'default'} variant="soft" size="sm">
                              {getCategoryLabel(exp.category_type)}
                            </Chip>
                          </td>
                          <td className="max-w-[200px] truncate px-4 text-sm text-[var(--pos-muted)]" title={exp.note}>
                            {exp.note || '-'}
                          </td>
                          <td className="px-4 text-right text-sm font-black text-[var(--pos-text)]">
                            ฿{exp.amount?.toLocaleString()}
                          </td>
                          <td className="px-4 text-center">
                            <Button
                              variant="ghost"
                              isIconOnly
                              size="sm"
                              onPress={() => handleDelete(exp.expense_id)}
                              className="text-red-400 hover:text-red-600"
                              aria-label={t('common.delete')}
                            >
                              <Trash2 size={18} />
                            </Button>
                          </td>
                        </tr>
                      );
                    })
                  ) : (
                    <tr><td colSpan={6} className="text-center py-8 text-gray-400">{t('expenses.noData')}</td></tr>
                  )}
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Floating action button to add an expense */}
      <Button
        onPress={() => setIsFormOpen(true)}
        aria-label={t('expenses.addExpense')}
        className="fixed bottom-6 right-6 z-40 h-14 w-14 rounded-full bg-[var(--pos-teal)] p-0 text-white shadow-lg transition hover:bg-[var(--pos-teal-dark)]"
      >
        <Plus size={28} />
      </Button>

      {/* Add expense modal */}
      <Modal isOpen={isFormOpen} onOpenChange={setIsFormOpen}>
        <ModalBackdrop />
        <ModalContainer placement="center">
          <ModalDialog>
            <ModalHeader className="d-flex flex-row justify-between">
              <ModalHeading>{t('expenses.addNew')}</ModalHeading>
              <Button isIconOnly variant="ghost" size="sm" onPress={() => setIsFormOpen(false)}>
                <X size={18} />
              </Button>
            </ModalHeader>

            <form id="expense-form" onSubmit={handleSubmit(onSubmit)}>
              <ModalBody>
                <div className="space-y-4">
                  <div>
                    <label className="mb-1 block text-sm font-bold text-[var(--pos-muted)]">{t('common.date')}</label>
                    <Controller
                      name="expense_date"
                      control={control}
                      render={({ field: { onChange, value } }) => (
                        <HeroDatePicker value={value} onChange={onChange} placeholder={t('expenses.selectDateFilter')} />
                      )}
                    />
                    {errors.expense_date && <p className="text-red-500 text-xs mt-1">{errors.expense_date.message}</p>}
                  </div>

                  <div>
                    <label className="mb-1 block text-sm font-bold text-[var(--pos-muted)]">{t('common.branch')}</label>
                    <div className="relative">
                      <div className="pointer-events-none absolute inset-y-0 left-0 z-10 flex items-center pl-3 text-[var(--pos-muted)]">
                        <MapPin size={16} />
                      </div>
                      <Controller
                        name="branch_id"
                        control={control}
                        render={({ field: { onChange, value } }) => (
                          <PosSelect
                            value={value || ''}
                            onChange={onChange}
                            placeholder={t('expenses.selectBranch')}
                            className="w-full"
                            icon={<MapPin size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 z-10 text-[var(--pos-muted)]" />}
                            options={branches.map(b => ({ value: b.branch_id, label: b.name }))}
                          />
                        )}
                      />
                    </div>
                    {errors.branch_id && <p className="text-red-500 text-xs mt-1">{errors.branch_id.message}</p>}
                  </div>

                  <div>
                    <label className="mb-1 block text-sm font-bold text-[var(--pos-muted)]">{t('common.category')}</label>
                    <div className="relative">
                      <div className="pointer-events-none absolute inset-y-0 left-0 z-10 flex items-center pl-3 text-[var(--pos-muted)]">
                        <Tag size={16} />
                      </div>
                      <Controller
                        name="category_type"
                        control={control}
                        render={({ field: { onChange, value } }) => (
                          <PosSelect
                            value={value || ''}
                            onChange={onChange}
                            className="w-full"
                            icon={<Tag size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 z-10 text-[var(--pos-muted)]" />}
                            options={CATEGORIES.map(cat => ({ value: cat.value, label: cat.label }))}
                          />
                        )}
                      />
                    </div>
                    {errors.category_type && <p className="text-red-500 text-xs mt-1">{errors.category_type.message}</p>}
                  </div>

                  <div>
                    <label className="mb-1 block text-sm font-bold text-[var(--pos-muted)]">{t('expenses.amountLabel')}</label>
                    <Controller
                      name="amount"
                      control={control}
                      render={({ field: { onChange, value } }) => (
                        <NumberField.Root
                          value={value ? Number(value) : undefined}
                          onChange={onChange}
                          minValue={0}
                          fullWidth
                        >
                          <NumberField.Group className="pos-input">
                            <NumberField.DecrementButton aria-label={t('expenses.decrease')}>−</NumberField.DecrementButton>
                            <NumberField.Input className="text-right" placeholder="0.00" />
                            <NumberField.IncrementButton aria-label={t('expenses.increase')}>+</NumberField.IncrementButton>
                          </NumberField.Group>
                        </NumberField.Root>
                      )}
                    />
                    {errors.amount && <p className="text-red-500 text-xs mt-1">{errors.amount.message}</p>}
                  </div>

                  <div>
                    <label className="mb-1 block text-sm font-bold text-[var(--pos-muted)]">{t('expenses.note')}</label>
                    <div className="relative">
                      <div className="absolute left-3 top-3 z-10 text-[var(--pos-muted)]">
                        <FileText size={16} />
                      </div>
                      <TextArea
                        {...register('note')}
                        rows={3}
                        className="pos-input resize-none pl-10"
                        placeholder={t('expenses.detailsPlaceholder')}
                        fullWidth
                      />
                    </div>
                  </div>
                </div>
              </ModalBody>

              <ModalFooter>
                <Button variant="secondary" onPress={() => setIsFormOpen(false)}>
                  {t('common.cancel')}
                </Button>
                <Button
                  type="submit"
                  variant="primary"
                  className="pos-btn-teal"
                  isDisabled={isSubmitting}
                >
                  {isSubmitting ? t('common.saving') : t('expenses.saveExpense')}
                </Button>
              </ModalFooter>
            </form>
          </ModalDialog>
        </ModalContainer>
      </Modal>
    </div>
  );
}
