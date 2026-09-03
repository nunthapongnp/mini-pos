import { useState, useEffect } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import * as z from 'zod';
import { toast } from 'sonner';
import { useTranslation } from 'react-i18next';
import { Plus, Edit, Store, Trash2 } from 'lucide-react';
import { getBranches, addBranch, updateBranch, deleteBranch } from '../../lib/firestore';
import type { Branch } from '../../types';
import { useAuthStore } from '../../stores';
import {
  Button, Chip, Input,
  Modal, ModalBackdrop, ModalContainer, ModalDialog, ModalHeader, ModalHeading,
  ModalCloseTrigger, ModalBody, ModalFooter
} from '@heroui/react';

export default function BranchManagement() {
  const { t } = useTranslation();
  const userProfile = useAuthStore((s) => s.userProfile);
  const isAdmin = userProfile?.role === 'admin';
  const [branches, setBranches] = useState<Branch[]>([]);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<Branch | null>(null);

  const branchSchema = z.object({
    name: z.string().min(1, t('branch.nameRequired')),
    branch_prefix: z.string().min(1, t('branch.prefixRequired')).max(3, t('branch.prefixTooLong')),
    promptpay_no: z.string().optional()
  });

  const form = useForm({
    resolver: zodResolver(branchSchema),
    defaultValues: { name: '', branch_prefix: '', promptpay_no: '' }
  });

  const fetchBranches = async () => {
    try {
      const data = await getBranches();
      setBranches(data || []);
    } catch {
      toast.error(t('branch.cannotFetch'));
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
        toast.success(t('branch.updated'));
      } else {
        await addBranch(data);
        toast.success(t('branch.added'));
      }
      setIsModalOpen(false);
      fetchBranches();
    } catch {
      toast.error(t('branch.saveError'));
    }
  };

  const handleDelete = async (id: string) => {
    if (window.confirm(t('branch.confirmDelete'))) {
      try {
        await deleteBranch(id);
        toast.success(t('branch.deleted'));
        fetchBranches();
      } catch {
        toast.error(t('branch.deleteError'));
      }
    }
  };

  return (
    <>
      <section>
        <div className="flex justify-between items-center mb-4">
          <h2 className="flex items-center gap-2 text-lg font-black text-[var(--pos-text)]">
            <Store size={20} /> {t('branch.title')}
          </h2>
          <Button
            onPress={() => openModal()}
            variant="primary"
            size="md"
            className="pos-btn-primary min-h-10"
          >
            <Plus size={16} /> {t('branch.addBranch')}
          </Button>
        </div>

        <div className="pos-card-flat overflow-hidden">
          <table className="table-like text-left">
            <thead>
              <tr>
                <th className="px-4">{t('branch.code')}</th>
                <th className="px-4">{t('branch.name')}</th>
                <th className="px-4">{t('branch.promptpay')}</th>
                <th className="px-4 text-right">{t('branch.manage')}</th>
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
                      aria-label={t('branch.edit')}
                      className="inline-flex text-[var(--pos-muted)] hover:text-[var(--pos-teal)]"
                    >
                      <Edit size={16} />
                    </Button>
                    {isAdmin && (
                      <Button
                        onPress={() => handleDelete(branch.branch_id)}
                        variant="ghost"
                        isIconOnly
                        size="sm"
                        aria-label={t('branch.delete')}
                        className="inline-flex text-[var(--pos-muted)] hover:text-red-600"
                      >
                        <Trash2 size={16} />
                      </Button>
                    )}
                  </td>
                </tr>
              ))}
              {branches.length === 0 && (
                <tr>
                  <td colSpan={4} className="px-4 py-8 text-center text-[var(--pos-muted)]">{t('branch.noData')}</td>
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
              <ModalHeading>{editingItem ? t('branch.editTitle') : t('branch.addTitle')}</ModalHeading>
              <ModalCloseTrigger />
            </ModalHeader>
            <form onSubmit={form.handleSubmit(onSubmit)}>
              <ModalBody className="space-y-4">
                <div>
                  <label className="mb-1 block text-sm font-bold text-[var(--pos-muted)]">{t('branch.nameLabel')}</label>
                  <Input {...form.register('name')} fullWidth className="pos-input" />
                  {form.formState.errors.name && <p className="text-red-500 text-xs mt-1">{form.formState.errors.name.message}</p>}
                </div>

                <div>
                  <label className="mb-1 block text-sm font-bold text-[var(--pos-muted)]">{t('branch.prefixLabel')}</label>
                  <Input
                    {...form.register('branch_prefix')}
                    fullWidth
                    className="pos-input uppercase"
                    placeholder={t('branch.prefixPlaceholder')}
                    maxLength={3}
                  />
                  {form.formState.errors.branch_prefix && <p className="text-red-500 text-xs mt-1">{form.formState.errors.branch_prefix.message}</p>}
                </div>

                <div>
                  <label className="mb-1 block text-sm font-bold text-[var(--pos-muted)]">{t('branch.promptpayLabel')}</label>
                  <Input
                    {...form.register('promptpay_no')}
                    fullWidth
                    className="pos-input"
                    placeholder={t('branch.phonePlaceholder')}
                  />
                </div>
              </ModalBody>
              <ModalFooter>
                <Button type="button" variant="secondary" onPress={() => setIsModalOpen(false)}>
                  {t('branch.cancel')}
                </Button>
                <Button type="submit" variant="primary" className="pos-btn-primary" isDisabled={form.formState.isSubmitting}>
                  {form.formState.isSubmitting ? t('common.saving') : t('common.save')}
                </Button>
              </ModalFooter>
            </form>
          </ModalDialog>
        </ModalContainer>
      </Modal>
    </>
  );
}
