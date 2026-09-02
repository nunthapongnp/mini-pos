import { useState, useEffect } from 'react';
import { useForm, Controller } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import * as z from 'zod';
import { toast } from 'sonner';
import { Trash2, MapPin, Tag, FileText, Plus, X } from 'lucide-react';
import { format, startOfDay, endOfDay, parseISO } from 'date-fns';
import {
  Button,
  Card,
  CardContent,
  TextArea,
  Select,
  ListBox,
  ListBoxItem,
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
import HeroDatePicker from '../components/HeroDatePicker';
import type { Branch, Expense } from '../types';
import { getBranches, getExpensesByBranch, addExpense, deleteExpense } from '../lib/firestore';

const expenseSchema = z.object({
  expense_date: z.string().min(1, 'กรุณาเลือกวันที่'),
  category_type: z.string().min(1, 'กรุณาเลือกหมวดหมู่'),
  amount: z.coerce
    .number({ message: 'กรุณาระบุจำนวนเงินให้ถูกต้อง' })
    .positive('จำนวนเงินต้องมากกว่า 0'),
  note: z.string().optional(),
  branch_id: z.string().min(1, 'กรุณาเลือกสาขา'),
});

type FormInput = z.input<typeof expenseSchema>;
type FormValues = z.output<typeof expenseSchema>;

const CATEGORIES = [
  { value: 'fixed', label: 'รายจ่ายถาวร' },
  { value: 'recurring', label: 'รายจ่ายหมุนเวียน' },
  { value: 'people', label: 'รายจ่ายเกี่ยวกับคน' }
];

const CATEGORY_COLORS: Record<string, 'danger' | 'warning' | 'accent' | 'default'> = {
  fixed: 'danger',
  recurring: 'warning',
  people: 'accent',
};

export default function Expenses() {
  const [branches, setBranches] = useState<Branch[]>([]);
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [loading, setLoading] = useState(false);
  
  // Filters
  const [filterBranch, setFilterBranch] = useState('all');
  const [filterDate, setFilterDate] = useState(format(new Date(), 'yyyy-MM-dd'));
  const [isFormOpen, setIsFormOpen] = useState(false);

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
        toast.error('ไม่สามารถดึงข้อมูลสาขาได้');
      }
    };
    fetchBranches();
  }, []);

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
      toast.error('ไม่สามารถดึงข้อมูลรายจ่ายได้');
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
      toast.success('บันทึกรายจ่ายสำเร็จ');
      reset({ ...data, amount: '', note: '' });
      setIsFormOpen(false);
      fetchExpenses();
    } catch (error) {
      toast.error('เกิดข้อผิดพลาดในการบันทึกรายจ่าย');
    }
  };

  const handleDelete = async (id: string) => {
    if (window.confirm('คุณต้องการลบรายจ่ายนี้ใช่หรือไม่?')) {
      try {
        await deleteExpense(id);
        toast.success('ลบรายจ่ายสำเร็จ');
        setExpenses(prev => prev.filter(e => e.expense_id !== id));
      } catch (error) {
        toast.error('ไม่สามารถลบรายจ่ายได้');
      }
    }
  };

  const getCategoryLabel = (val: string) => CATEGORIES.find(c => c.value === val)?.label || val;

  return (
    <div className="min-h-full space-y-6 bg-[#f3f4ef] p-5 lg:p-8">
      <header>
        <h1 className="text-3xl font-black text-[var(--pos-text)]">Expenses</h1>
        <p className="mt-1 text-sm font-medium text-[var(--pos-muted)]">บันทึกและติดตามรายจ่ายของแต่ละสาขา</p>
      </header>

      <div className="flex flex-col gap-6">
        {/* List Section */}
        <Card className="pos-card-flat p-5">
          <CardContent className="p-0">
            <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center mb-4 gap-4">
              <h2 className="text-lg font-black text-[var(--pos-text)]">ประวัติรายจ่าย</h2>
              
              <div className="flex flex-wrap items-center gap-2">
                <Select.Root
                  fullWidth={false}
                  className="min-w-[130px]"
                  selectedKey={filterBranch}
                  onSelectionChange={(key) => setFilterBranch(String(key))}
                >
                  <Select.Trigger><Select.Value /></Select.Trigger>
                  <Select.Popover>
                    <ListBox>
                      <ListBoxItem id="all">ทุกสาขา</ListBoxItem>
                      {branches.map(b => (
                        <ListBoxItem key={b.branch_id} id={b.branch_id}>{b.name}</ListBoxItem>
                      ))}
                    </ListBox>
                  </Select.Popover>
                </Select.Root>

                <HeroDatePicker
                  value={filterDate}
                  onChange={setFilterDate}
                  className="min-w-[140px]"
                  placeholder="เลือกวันที่"
                />
                {filterDate && (
                  <button 
                    onClick={() => setFilterDate('')}
                    className="text-sm font-bold text-[var(--pos-muted)] hover:text-[var(--pos-teal)]"
                  >
                    ล้าง
                  </button>
                )}
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="table-like text-left">
                <thead>
                  <tr>
                    <th className="px-4">วันที่</th>
                    <th className="px-4">สาขา</th>
                    <th className="px-4">หมวดหมู่</th>
                    <th className="px-4">รายละเอียด</th>
                    <th className="px-4 text-right">จำนวนเงิน</th>
                    <th className="px-4 text-center">จัดการ</th>
                  </tr>
                </thead>
                <tbody>
                  {loading ? (
                    <tr><td colSpan={6} className="text-center py-8"><Spinner size="lg" /></td></tr>
                  ) : expenses.length > 0 ? (
                    expenses.map(exp => {
                      const branch = branches.find(b => b.branch_id === exp.branch_id);
                      return (
                        <tr key={exp.expense_id} className="border-b border-gray-100 hover:bg-gray-50 transition-colors">
                          <td className="px-4 text-sm text-[var(--pos-muted)]">
                            {exp.expense_date && 'toDate' in exp.expense_date ? format(exp.expense_date.toDate(), 'dd/MM/yyyy') : '-'}
                          </td>
                          <td className="px-4 text-sm font-bold text-[var(--pos-text)]">
                            {branch ? branch.name : 'ไม่ทราบ'}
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
                              aria-label="ลบ"
                            >
                              <Trash2 size={18} />
                            </Button>
                          </td>
                        </tr>
                      );
                    })
                  ) : (
                    <tr><td colSpan={6} className="text-center py-8 text-gray-400">ไม่พบข้อมูลรายจ่าย</td></tr>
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
        aria-label="เพิ่มรายจ่าย"
        className="fixed bottom-6 right-6 z-40 h-14 w-14 rounded-full bg-[var(--pos-teal)] p-0 text-white shadow-lg transition hover:bg-[var(--pos-teal-dark)]"
      >
        <Plus size={28} />
      </Button>

      {/* Add expense modal */}
      <Modal isOpen={isFormOpen} onOpenChange={setIsFormOpen}>
        <ModalBackdrop />
        <ModalContainer placement="center">
          <ModalDialog>
            <ModalHeader>
              <ModalHeading>เพิ่มรายการใหม่</ModalHeading>
              <Button isIconOnly variant="ghost" size="sm" onPress={() => setIsFormOpen(false)}>
                <X size={18} />
              </Button>
            </ModalHeader>

            <form id="expense-form" onSubmit={handleSubmit(onSubmit)}>
              <ModalBody>
                <div className="space-y-4">
                  <div>
                    <label className="mb-1 block text-sm font-bold text-[var(--pos-muted)]">วันที่</label>
                    <Controller
                      name="expense_date"
                      control={control}
                      render={({ field: { onChange, value } }) => (
                        <HeroDatePicker value={value} onChange={onChange} placeholder="เลือกวันที่" />
                      )}
                    />
                    {errors.expense_date && <p className="text-red-500 text-xs mt-1">{errors.expense_date.message}</p>}
                  </div>

                  <div>
                    <label className="mb-1 block text-sm font-bold text-[var(--pos-muted)]">สาขา</label>
                    <div className="relative">
                      <div className="pointer-events-none absolute inset-y-0 left-0 z-10 flex items-center pl-3 text-[var(--pos-muted)]">
                        <MapPin size={16} />
                      </div>
                      <Controller
                        name="branch_id"
                        control={control}
                        render={({ field: { onChange, value } }) => (
                          <Select.Root
                            fullWidth
                            className="pl-10"
                            selectedKey={value || undefined}
                            onSelectionChange={(key) => onChange(String(key))}
                          >
                            <Select.Trigger><Select.Value /></Select.Trigger>
                            <Select.Popover>
                              <ListBox>
                                <ListBoxItem id="">เลือกสาขา</ListBoxItem>
                                {branches.map(b => (
                                  <ListBoxItem key={b.branch_id} id={b.branch_id}>{b.name}</ListBoxItem>
                                ))}
                              </ListBox>
                            </Select.Popover>
                          </Select.Root>
                        )}
                      />
                    </div>
                    {errors.branch_id && <p className="text-red-500 text-xs mt-1">{errors.branch_id.message}</p>}
                  </div>

                  <div>
                    <label className="mb-1 block text-sm font-bold text-[var(--pos-muted)]">หมวดหมู่</label>
                    <div className="relative">
                      <div className="pointer-events-none absolute inset-y-0 left-0 z-10 flex items-center pl-3 text-[var(--pos-muted)]">
                        <Tag size={16} />
                      </div>
                      <Controller
                        name="category_type"
                        control={control}
                        render={({ field: { onChange, value } }) => (
                          <Select.Root
                            fullWidth
                            className="pl-10"
                            selectedKey={value || undefined}
                            onSelectionChange={(key) => onChange(String(key))}
                          >
                            <Select.Trigger><Select.Value /></Select.Trigger>
                            <Select.Popover>
                              <ListBox>
                                {CATEGORIES.map(cat => (
                                  <ListBoxItem key={cat.value} id={cat.value}>{cat.label}</ListBoxItem>
                                ))}
                              </ListBox>
                            </Select.Popover>
                          </Select.Root>
                        )}
                      />
                    </div>
                    {errors.category_type && <p className="text-red-500 text-xs mt-1">{errors.category_type.message}</p>}
                  </div>

                  <div>
                    <label className="mb-1 block text-sm font-bold text-[var(--pos-muted)]">จำนวนเงิน (บาท)</label>
                    <Controller
                      name="amount"
                      control={control}
                      render={({ field: { onChange, value } }) => (
                        <NumberField.Root
                          value={value ? Number(value) : undefined}
                          onValueChange={onChange}
                          minValue={0}
                          fullWidth
                        >
                          <NumberField.Group className="pos-input">
                            <NumberField.DecrementButton aria-label="ลด">−</NumberField.DecrementButton>
                            <NumberField.Input className="text-right" placeholder="0.00" />
                            <NumberField.IncrementButton aria-label="เพิ่ม">+</NumberField.IncrementButton>
                          </NumberField.Group>
                        </NumberField.Root>
                      )}
                    />
                    {errors.amount && <p className="text-red-500 text-xs mt-1">{errors.amount.message}</p>}
                  </div>

                  <div>
                    <label className="mb-1 block text-sm font-bold text-[var(--pos-muted)]">หมายเหตุ (ถ้ามี)</label>
                    <div className="relative">
                      <div className="absolute left-3 top-3 z-10 text-[var(--pos-muted)]">
                        <FileText size={16} />
                      </div>
                      <TextArea
                        {...register('note')}
                        rows={3}
                        className="pos-input resize-none pl-10"
                        placeholder="รายละเอียดเพิ่มเติม..."
                        fullWidth
                      />
                    </div>
                  </div>
                </div>
              </ModalBody>

              <ModalFooter>
                <Button variant="secondary" onPress={() => setIsFormOpen(false)}>
                  ยกเลิก
                </Button>
                <Button
                  type="submit"
                  variant="primary"
                  className="pos-btn-teal"
                  isDisabled={isSubmitting}
                >
                  {isSubmitting ? 'กำลังบันทึก...' : 'บันทึกรายจ่าย'}
                </Button>
              </ModalFooter>
            </form>
          </ModalDialog>
        </ModalContainer>
      </Modal>
    </div>
  );
}
