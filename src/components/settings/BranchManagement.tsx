import { useState, useEffect } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import * as z from 'zod';
import { toast } from 'sonner';
import { Plus, Edit, Store } from 'lucide-react';
import { getBranches, addBranch, updateBranch } from '../../lib/firestore';
import type { Branch } from '../../types';
import {
  Button, Chip, Input,
  Modal, ModalBackdrop, ModalContainer, ModalDialog, ModalHeader, ModalHeading,
  ModalCloseTrigger, ModalBody, ModalFooter
} from '@heroui/react';

const branchSchema = z.object({
  name: z.string().min(1, 'กรุณาระบุชื่อสาขา'),
  branch_prefix: z.string().min(1, 'กรุณาระบุรหัสสาขา (เช่น A)').max(3, 'รหัสสาขาไม่ควรเกิน 3 ตัวอักษร'),
  promptpay_no: z.string().optional()
});

export default function BranchManagement() {
  const [branches, setBranches] = useState<Branch[]>([]);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<Branch | null>(null);

  const form = useForm({
    resolver: zodResolver(branchSchema),
    defaultValues: { name: '', branch_prefix: '', promptpay_no: '' }
  });

  const fetchBranches = async () => {
    try {
      const data = await getBranches();
      setBranches(data || []);
    } catch {
      toast.error('ไม่สามารถดึงข้อมูลสาขาได้');
    }
  };

  useEffect(() => {
    fetchBranches();
  }, []);

  const openModal = (branch: Branch | null = null) => {
    if (branch) {
      setEditingItem(branch);
      form.reset({
        name: branch.name,
        branch_prefix: branch.branch_prefix,
        promptpay_no: branch.promptpay_no || ''
      });
    } else {
      setEditingItem(null);
      form.reset({ name: '', branch_prefix: '', promptpay_no: '' });
    }
    setIsModalOpen(true);
  };

  const onSubmit = async (data: z.infer<typeof branchSchema>) => {
    try {
      if (editingItem) {
        await updateBranch(editingItem.branch_id, data);
        toast.success('อัพเดทสาขาสำเร็จ');
      } else {
        await addBranch(data);
        toast.success('เพิ่มสาขาสำเร็จ');
      }
      setIsModalOpen(false);
      fetchBranches();
    } catch {
      toast.error('เกิดข้อผิดพลาดในการบันทึกสาขา');
    }
  };

  return (
    <>
      <section>
        <div className="flex justify-between items-center mb-4">
          <h2 className="flex items-center gap-2 text-lg font-black text-[var(--pos-text)]">
            <Store size={20} /> จัดการสาขา
          </h2>
          <Button
            onPress={() => openModal()}
            variant="primary"
            size="md"
            className="pos-btn-primary min-h-10"
          >
            <Plus size={16} /> เพิ่มสาขา
          </Button>
        </div>

        <div className="pos-card-flat overflow-hidden">
          <table className="table-like text-left">
            <thead>
              <tr>
                <th className="px-4">รหัส</th>
                <th className="px-4">ชื่อสาขา</th>
                <th className="px-4">พร้อมเพย์รับเงิน</th>
                <th className="px-4 text-right">จัดการ</th>
              </tr>
            </thead>
            <tbody>
              {branches.map(branch => (
                <tr key={branch.branch_id} className="hover:bg-gray-50">
                  <td className="px-4 font-mono text-[var(--pos-muted)]">
                    <Chip color="accent" variant="soft" size="sm">{branch.branch_prefix}</Chip>
                  </td>
                  <td className="px-4 font-bold text-[var(--pos-text)]">{branch.name}</td>
                  <td className="px-4 text-[var(--pos-muted)]">{branch.promptpay_no || '-'}</td>
                  <td className="px-4 text-right">
                    <Button
                      onPress={() => openModal(branch)}
                      variant="ghost"
                      isIconOnly
                      size="sm"
                      aria-label="แก้ไข"
                      className="inline-flex text-[var(--pos-muted)] hover:text-[var(--pos-teal)]"
                    >
                      <Edit size={16} />
                    </Button>
                  </td>
                </tr>
              ))}
              {branches.length === 0 && (
                <tr>
                  <td colSpan={4} className="px-4 py-8 text-center text-[var(--pos-muted)]">ยังไม่มีข้อมูลสาขา</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      <Modal isOpen={isModalOpen} onOpenChange={setIsModalOpen}>
        <ModalBackdrop />
        <ModalContainer placement="center">
          <ModalDialog>
            <ModalHeader className="d-flex flex-row justify-between">
              <ModalHeading>{editingItem ? 'แก้ไขสาขา' : 'เพิ่มสาขาใหม่'}</ModalHeading>
              <ModalCloseTrigger />
            </ModalHeader>
            <form onSubmit={form.handleSubmit(onSubmit)}>
              <ModalBody className="space-y-4">
                <div>
                  <label className="mb-1 block text-sm font-bold text-[var(--pos-muted)]">ชื่อสาขา</label>
                  <Input {...form.register('name')} fullWidth className="pos-input" />
                  {form.formState.errors.name && <p className="text-red-500 text-xs mt-1">{form.formState.errors.name.message}</p>}
                </div>

                <div>
                  <label className="mb-1 block text-sm font-bold text-[var(--pos-muted)]">รหัสสาขา (Prefix สำหรับออกบิล)</label>
                  <Input
                    {...form.register('branch_prefix')}
                    fullWidth
                    className="pos-input uppercase"
                    placeholder="เช่น A, B, BKK"
                    maxLength={3}
                  />
                  {form.formState.errors.branch_prefix && <p className="text-red-500 text-xs mt-1">{form.formState.errors.branch_prefix.message}</p>}
                </div>

                <div>
                  <label className="mb-1 block text-sm font-bold text-[var(--pos-muted)]">เบอร์พร้อมเพย์รับเงิน (ตัวเลือก)</label>
                  <Input
                    {...form.register('promptpay_no')}
                    fullWidth
                    className="pos-input"
                    placeholder="08X-XXX-XXXX หรือ เลขบัตรประชาชน"
                  />
                </div>
              </ModalBody>
              <ModalFooter>
                <Button type="button" variant="secondary" onPress={() => setIsModalOpen(false)}>
                  ยกเลิก
                </Button>
                <Button type="submit" variant="primary" className="pos-btn-primary" isDisabled={form.formState.isSubmitting}>
                  {form.formState.isSubmitting ? 'กำลังบันทึก...' : 'บันทึก'}
                </Button>
              </ModalFooter>
            </form>
          </ModalDialog>
        </ModalContainer>
      </Modal>
    </>
  );
}
