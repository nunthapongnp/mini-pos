import { useState, useEffect } from 'react';
import { useForm, Controller } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import * as z from 'zod';
import { NumericFormat } from 'react-number-format';
import { toast } from 'sonner';
import { Plus, Edit, Trash2, Utensils, Image as ImageIcon } from 'lucide-react';
import { getMenus, addMenu, updateMenu, deleteMenu } from '../../lib/firestore';
import type { MenuItem } from '../../types';
import {
  Button, Card, CardContent, Chip, Input, Checkbox,
  Modal, ModalBackdrop, ModalContainer, ModalDialog, ModalHeader, ModalHeading,
  ModalCloseTrigger, ModalBody, ModalFooter
} from '@heroui/react';

const menuSchema = z.object({
  name: z.string().min(1, 'กรุณาระบุชื่อเมนู'),
  price: z.coerce.number({ message: 'กรุณาระบุราคา' }).positive({ message: 'ราคาต้องมากกว่า 0' }),
  category: z.string().optional(),
  image_url: z.string().optional(),
  is_active: z.boolean().default(true)
});

export default function MenuManagement() {
  const [menus, setMenus] = useState<MenuItem[]>([]);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<MenuItem | null>(null);

  const form = useForm({
    resolver: zodResolver(menuSchema),
    defaultValues: { name: '', price: '', category: '', image_url: '', is_active: true }
  });

  const fetchMenus = async () => {
    try {
      const data = await getMenus();
      setMenus(data || []);
    } catch {
      toast.error('ไม่สามารถดึงข้อมูลเมนูได้');
    }
  };

  useEffect(() => {
    fetchMenus();
  }, []);

  const openModal = (menu: MenuItem | null = null) => {
    if (menu) {
      setEditingItem(menu);
      form.reset({
        name: menu.name,
        price: menu.price,
        category: menu.category || '',
        image_url: menu.image_url || '',
        is_active: menu.is_active !== false
      });
    } else {
      setEditingItem(null);
      form.reset({ name: '', price: '', category: '', image_url: '', is_active: true });
    }
    setIsModalOpen(true);
  };

  const onSubmit = async (data: z.infer<typeof menuSchema>) => {
    try {
      if (editingItem) {
        await updateMenu(editingItem.menu_id, data);
        toast.success('อัพเดทเมนูสำเร็จ');
      } else {
        await addMenu(data);
        toast.success('เพิ่มเมนูสำเร็จ');
      }
      setIsModalOpen(false);
      fetchMenus();
    } catch {
      toast.error('เกิดข้อผิดพลาดในการบันทึกเมนู');
    }
  };

  const handleToggle = async (menu: MenuItem) => {
    try {
      await updateMenu(menu.menu_id, { is_active: !menu.is_active });
      fetchMenus();
    } catch {
      toast.error('ไม่สามารถเปลี่ยนสถานะได้');
    }
  };

  const handleDelete = async (id: string) => {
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

  return (
    <>
      <section>
        <div className="flex justify-between items-center mb-4">
          <h2 className="flex items-center gap-2 text-lg font-black text-[var(--pos-text)]">
            <Utensils size={20} /> จัดการเมนู
          </h2>
          <Button
            onPress={() => openModal()}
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
                    onPress={() => handleToggle(menu)}
                    variant="ghost"
                    size="sm"
                    className={menu.is_active !== false ? 'font-bold text-[var(--pos-teal)]' : 'font-bold text-[var(--pos-muted)]'}
                  >
                    {menu.is_active !== false ? 'กำลังใช้งาน' : 'ปิดใช้งาน'}
                  </Button>
                  <div className="flex gap-1">
                    <Button
                      onPress={() => openModal(menu)}
                      variant="ghost"
                      isIconOnly
                      size="sm"
                      aria-label="แก้ไข"
                    >
                      <Edit size={16} />
                    </Button>
                    <Button
                      onPress={() => handleDelete(menu.menu_id)}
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
      </section>

      <Modal isOpen={isModalOpen} onOpenChange={setIsModalOpen}>
        <ModalBackdrop />
        <ModalContainer placement="center">
          <ModalDialog>
            <ModalHeader className="d-flex flex-row justify-between">
              <ModalHeading>{editingItem ? 'แก้ไขเมนู' : 'เพิ่มเมนูใหม่'}</ModalHeading>
              <ModalCloseTrigger />
            </ModalHeader>
            <form onSubmit={form.handleSubmit(onSubmit)}>
              <ModalBody className="space-y-4">
                <div>
                  <label className="mb-1 block text-sm font-bold text-[var(--pos-muted)]">ชื่อเมนู</label>
                  <Input {...form.register('name')} fullWidth className="pos-input" />
                  {form.formState.errors.name && <p className="text-red-500 text-xs mt-1">{form.formState.errors.name.message}</p>}
                </div>

                <div>
                  <label className="mb-1 block text-sm font-bold text-[var(--pos-muted)]">ราคา (บาท)</label>
                  <Controller
                    name="price"
                    control={form.control}
                    render={({ field: { onChange, value } }) => (
                      <NumericFormat
                        value={value as string | number}
                        onValueChange={(v) => onChange(v.floatValue)}
                        className="pos-input w-full px-3 py-2"
                      />
                    )}
                  />
                  {form.formState.errors.price && <p className="text-red-500 text-xs mt-1">{form.formState.errors.price.message}</p>}
                </div>

                <div>
                  <label className="mb-1 block text-sm font-bold text-[var(--pos-muted)]">URL รูปภาพ (ตัวเลือก)</label>
                  <Input {...form.register('image_url')} fullWidth placeholder="https://..." className="pos-input" />
                </div>

                <div>
                  <label className="mb-1 block text-sm font-bold text-[var(--pos-muted)]">หมวดหมู่ (ตัวเลือก)</label>
                  <Input {...form.register('category')} fullWidth placeholder="เช่น อาหารจานเดียว, เครื่องดื่ม" className="pos-input" />
                </div>

                <div className="flex items-center gap-2 pt-2">
                  <Controller
                    name="is_active"
                    control={form.control}
                    render={({ field: { value, onChange } }) => (
                      <Checkbox isSelected={!!value} onChange={onChange}>เปิดใช้งานทันที</Checkbox>
                    )}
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
