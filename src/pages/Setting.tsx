import { useState, useEffect } from 'react';
import { useForm, Controller } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import * as z from 'zod';
import { NumericFormat } from 'react-number-format';
import { toast } from 'sonner';
import { Plus, Edit, Trash2, Store, Utensils, Image as ImageIcon } from 'lucide-react';
import {
  getMenus, addMenu, updateMenu, deleteMenu,
  getBranches, addBranch, updateBranch
} from '../lib/firestore';
import type { MenuItem, Branch } from '../types';
import {
  Button, Card, CardContent, Chip, Input, Checkbox,
  Modal, ModalBackdrop, ModalContainer, ModalDialog, ModalHeader, ModalHeading,
  ModalCloseTrigger, ModalBody, ModalFooter, Tabs, TabList, Tab, TabPanel
} from '@heroui/react';

const menuSchema = z.object({
  name: z.string().min(1, 'กรุณาระบุชื่อเมนู'),
  price: z.coerce.number({ message: 'กรุณาระบุราคา' }).positive({ message: 'ราคาต้องมากกว่า 0' }),
  image_url: z.string().optional(),
  is_active: z.boolean().default(true)
});

const branchSchema = z.object({
  name: z.string().min(1, 'กรุณาระบุชื่อสาขา'),
  branch_prefix: z.string().min(1, 'กรุณาระบุรหัสสาขา (เช่น A)').max(3, 'รหัสสาขาไม่ควรเกิน 3 ตัวอักษร'),
  promptpay_no: z.string().optional()
});

export default function Setting() {
  const [activeTab, setActiveTab] = useState('menu');
  const [menus, setMenus] = useState<MenuItem[]>([]);
  const [branches, setBranches] = useState<Branch[]>([]);

  const [isMenuModalOpen, setIsMenuModalOpen] = useState(false);
  const [isBranchModalOpen, setIsBranchModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<MenuItem | Branch | null>(null);

  const menuForm = useForm({
    resolver: zodResolver(menuSchema),
    defaultValues: { name: '', price: '', image_url: '', is_active: true }
  });

  const branchForm = useForm({
    resolver: zodResolver(branchSchema),
    defaultValues: { name: '', branch_prefix: '', promptpay_no: '' }
  });

  const fetchMenus = async () => {
    try {
      const data = await getMenus();
      setMenus(data || []);
    } catch {
      toast.error('ไม่สามารถดึงข้อมูลเมนูได้');
    }
  };

  const fetchBranches = async () => {
    try {
      const data = await getBranches();
      setBranches(data || []);
    } catch {
      toast.error('ไม่สามารถดึงข้อมูลสาขาได้');
    }
  };

  useEffect(() => {
    fetchMenus();
    fetchBranches();
  }, []);

  const openMenuModal = (menu: MenuItem | null = null) => {
    if (menu) {
      setEditingItem(menu);
      menuForm.reset({
        name: menu.name,
        price: menu.price,
        image_url: menu.image_url || '',
        is_active: menu.is_active !== false
      });
    } else {
      setEditingItem(null);
      menuForm.reset({ name: '', price: '', image_url: '', is_active: true });
    }
    setIsMenuModalOpen(true);
  };

  const onMenuSubmit = async (data: z.infer<typeof menuSchema>) => {
    try {
      if (editingItem && 'menu_id' in editingItem) {
        await updateMenu(editingItem.menu_id, data);
        toast.success('อัพเดทเมนูสำเร็จ');
      } else {
        await addMenu(data);
        toast.success('เพิ่มเมนูสำเร็จ');
      }
      setIsMenuModalOpen(false);
      fetchMenus();
    } catch {
      toast.error('เกิดข้อผิดพลาดในการบันทึกเมนู');
    }
  };

  const handleToggleMenu = async (menu: MenuItem) => {
    try {
      await updateMenu(menu.menu_id, { is_active: !menu.is_active });
      fetchMenus();
    } catch {
      toast.error('ไม่สามารถเปลี่ยนสถานะได้');
    }
  };

  const handleDeleteMenu = async (id: string) => {
    if (window.confirm('คุณต้องการลบเมนูนี้ใช่หรือไม่?')) {
      try {
        await deleteMenu(id);
        toast.success('ลบเมนูสำเร็จ');
        fetchMenus();
      } catch {
        toast.error('ไม่สามารถลบเมนูได้');
      }
    }
  };

  const openBranchModal = (branch: Branch | null = null) => {
    if (branch) {
      setEditingItem(branch);
      branchForm.reset({
        name: branch.name,
        branch_prefix: branch.branch_prefix,
        promptpay_no: branch.promptpay_no || ''
      });
    } else {
      setEditingItem(null);
      branchForm.reset({ name: '', branch_prefix: '', promptpay_no: '' });
    }
    setIsBranchModalOpen(true);
  };

  const onBranchSubmit = async (data: z.infer<typeof branchSchema>) => {
    try {
      if (editingItem && 'branch_id' in editingItem) {
        await updateBranch(editingItem.branch_id, data);
        toast.success('อัพเดทสาขาสำเร็จ');
      } else {
        await addBranch(data);
        toast.success('เพิ่มสาขาสำเร็จ');
      }
      setIsBranchModalOpen(false);
      fetchBranches();
    } catch {
      toast.error('เกิดข้อผิดพลาดในการบันทึกสาขา');
    }
  };

  return (
    <div className="min-h-full space-y-6 bg-[#f3f4ef] p-5 lg:p-8">
      <header>
        <h1 className="text-3xl font-black text-[var(--pos-text)]">Settings</h1>
        <p className="mt-1 text-sm font-medium text-[var(--pos-muted)]">จัดการเมนู สาขา และข้อมูลรับชำระเงิน</p>
      </header>

      <Tabs
        aria-label="จัดการเมนูและสาขา"
        selectedKey={activeTab}
        onSelectionChange={(key) => setActiveTab(key as string)}
      >
        <TabList>
          <Tab id="menu" className="flex items-center gap-2">
            <Utensils size={18} /> จัดการเมนู
          </Tab>
          <Tab id="branch" className="flex items-center gap-2">
            <Store size={18} /> จัดการสาขา
          </Tab>
        </TabList>

        <TabPanel id="menu">
          <div className="space-y-4 pt-4">
            <div className="flex justify-between items-center">
              <h2 className="text-lg font-black text-[var(--pos-text)]">รายการเมนูทั้งหมด</h2>
              <Button
                onPress={() => openMenuModal()}
                variant="primary"
                size="md"
                className="pos-btn-primary min-h-10"
              >
                <Plus size={16} /> เพิ่มเมนู
              </Button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {menus.map(menu => (
                <Card
                  key={menu.menu_id}
                  variant="default"
                  className={`pos-card-flat overflow-hidden transition ${menu.is_active === false ? 'opacity-60' : ''}`}
                >
                  <div className="relative flex h-36 items-center justify-center bg-[#e7ebe3]">
                    {menu.image_url ? (
                      <img src={menu.image_url} alt={menu.name} className="w-full h-full object-cover" />
                    ) : (
                      <ImageIcon size={40} className="text-[#aeb5aa]" />
                    )}
                    {menu.is_active === false && (
                      <div className="absolute inset-0 bg-black/40 flex items-center justify-center">
                        <Chip color="danger" size="sm">ปิดใช้งาน</Chip>
                      </div>
                    )}
                  </div>
                  <CardContent className="p-4">
                    <div className="flex justify-between items-start mb-2">
                      <h3 className="line-clamp-1 font-black text-[var(--pos-text)]">{menu.name}</h3>
                      <span className="font-black text-[var(--pos-teal)]">฿{menu.price.toLocaleString()}</span>
                    </div>
                    <div className="mt-4 flex items-center justify-between border-t border-[var(--pos-border)] pt-4">
                      <Button
                        onPress={() => handleToggleMenu(menu)}
                        variant="ghost"
                        size="sm"
                        className={menu.is_active !== false ? 'font-bold text-[var(--pos-teal)]' : 'font-bold text-[var(--pos-muted)]'}
                      >
                        {menu.is_active !== false ? 'กำลังใช้งาน' : 'ปิดใช้งาน'}
                      </Button>
                      <div className="flex gap-1">
                        <Button
                          onPress={() => openMenuModal(menu)}
                          variant="ghost"
                          isIconOnly
                          size="sm"
                          aria-label="แก้ไข"
                        >
                          <Edit size={16} />
                        </Button>
                        <Button
                          onPress={() => handleDeleteMenu(menu.menu_id)}
                          variant="ghost"
                          isIconOnly
                          size="sm"
                          aria-label="ลบ"
                          className="text-[var(--pos-muted)] hover:text-red-600"
                        >
                          <Trash2 size={16} />
                        </Button>
                      </div>
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          </div>
        </TabPanel>

        <TabPanel id="branch">
          <div className="space-y-4 pt-4">
            <div className="flex justify-between items-center">
              <h2 className="text-lg font-black text-[var(--pos-text)]">สาขาทั้งหมด</h2>
              <Button
                onPress={() => openBranchModal()}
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
                          onPress={() => openBranchModal(branch)}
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
          </div>
        </TabPanel>
      </Tabs>

      <Modal isOpen={isMenuModalOpen} onOpenChange={setIsMenuModalOpen}>
        <ModalBackdrop />
        <ModalContainer placement="center">
          <ModalDialog>
            <ModalHeader>
              <ModalHeading>{editingItem ? 'แก้ไขเมนู' : 'เพิ่มเมนูใหม่'}</ModalHeading>
              <ModalCloseTrigger />
            </ModalHeader>
            <form onSubmit={menuForm.handleSubmit(onMenuSubmit)}>
              <ModalBody className="space-y-4">
                <div>
                  <label className="mb-1 block text-sm font-bold text-[var(--pos-muted)]">ชื่อเมนู</label>
                  <Input {...menuForm.register('name')} fullWidth className="pos-input" />
                  {menuForm.formState.errors.name && <p className="text-red-500 text-xs mt-1">{menuForm.formState.errors.name.message}</p>}
                </div>

                <div>
                  <label className="mb-1 block text-sm font-bold text-[var(--pos-muted)]">ราคา (บาท)</label>
                  <Controller
                    name="price"
                    control={menuForm.control}
                    render={({ field: { onChange, value } }) => (
                      <NumericFormat
                        value={value as string | number}
                        onValueChange={(v) => onChange(v.floatValue)}
                        className="pos-input w-full px-3 py-2"
                      />
                    )}
                  />
                  {menuForm.formState.errors.price && <p className="text-red-500 text-xs mt-1">{menuForm.formState.errors.price.message}</p>}
                </div>

                <div>
                  <label className="mb-1 block text-sm font-bold text-[var(--pos-muted)]">URL รูปภาพ (ตัวเลือก)</label>
                  <Input {...menuForm.register('image_url')} fullWidth placeholder="https://..." className="pos-input" />
                </div>

                <div className="flex items-center gap-2 pt-2">
                  <Controller
                    name="is_active"
                    control={menuForm.control}
                    render={({ field: { value, onChange } }) => (
                      <Checkbox isSelected={!!value} onChange={onChange}>เปิดใช้งานทันที</Checkbox>
                    )}
                  />
                </div>
              </ModalBody>
              <ModalFooter>
                <Button type="button" variant="secondary" onPress={() => setIsMenuModalOpen(false)}>
                  ยกเลิก
                </Button>
                <Button type="submit" variant="primary" className="pos-btn-primary" isDisabled={menuForm.formState.isSubmitting}>
                  {menuForm.formState.isSubmitting ? 'กำลังบันทึก...' : 'บันทึก'}
                </Button>
              </ModalFooter>
            </form>
          </ModalDialog>
        </ModalContainer>
      </Modal>

      <Modal isOpen={isBranchModalOpen} onOpenChange={setIsBranchModalOpen}>
        <ModalBackdrop />
        <ModalContainer placement="center">
          <ModalDialog>
            <ModalHeader>
              <ModalHeading>{editingItem ? 'แก้ไขสาขา' : 'เพิ่มสาขาใหม่'}</ModalHeading>
              <ModalCloseTrigger />
            </ModalHeader>
            <form onSubmit={branchForm.handleSubmit(onBranchSubmit)}>
              <ModalBody className="space-y-4">
                <div>
                  <label className="mb-1 block text-sm font-bold text-[var(--pos-muted)]">ชื่อสาขา</label>
                  <Input {...branchForm.register('name')} fullWidth className="pos-input" />
                  {branchForm.formState.errors.name && <p className="text-red-500 text-xs mt-1">{branchForm.formState.errors.name.message}</p>}
                </div>

                <div>
                  <label className="mb-1 block text-sm font-bold text-[var(--pos-muted)]">รหัสสาขา (Prefix สำหรับออกบิล)</label>
                  <Input
                    {...branchForm.register('branch_prefix')}
                    fullWidth
                    className="pos-input uppercase"
                    placeholder="เช่น A, B, BKK"
                    maxLength={3}
                  />
                  {branchForm.formState.errors.branch_prefix && <p className="text-red-500 text-xs mt-1">{branchForm.formState.errors.branch_prefix.message}</p>}
                </div>

                <div>
                  <label className="mb-1 block text-sm font-bold text-[var(--pos-muted)]">เบอร์พร้อมเพย์รับเงิน (ตัวเลือก)</label>
                  <Input
                    {...branchForm.register('promptpay_no')}
                    fullWidth
                    className="pos-input"
                    placeholder="08X-XXX-XXXX หรือ เลขบัตรประชาชน"
                  />
                </div>
              </ModalBody>
              <ModalFooter>
                <Button type="button" variant="secondary" onPress={() => setIsBranchModalOpen(false)}>
                  ยกเลิก
                </Button>
                <Button type="submit" variant="primary" className="pos-btn-primary" isDisabled={branchForm.formState.isSubmitting}>
                  {branchForm.formState.isSubmitting ? 'กำลังบันทึก...' : 'บันทึก'}
                </Button>
              </ModalFooter>
            </form>
          </ModalDialog>
        </ModalContainer>
      </Modal>
    </div>
  );
}
