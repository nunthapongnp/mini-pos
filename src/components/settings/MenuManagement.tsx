import { useState, useEffect, useRef } from 'react';
import { useForm, Controller } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import * as z from 'zod';
import { NumericFormat } from 'react-number-format';
import { toast } from 'sonner';
import { useTranslation } from 'react-i18next';
import {
  Plus, Edit, Trash2, Utensils, Image as ImageIcon, Upload,
  LayoutGrid, List, GripVertical, ArrowUp, ArrowDown, X,
} from 'lucide-react';
import { getMenus, addMenu, updateMenu, deleteMenu, reorderMenus } from '../../lib/firestore';
import { compressImage } from '../../lib/imageCompression';
import { uploadMenuImage, deleteMenuImage } from '../../lib/menuImage';
import type { MenuItem } from '../../types';
import {
  Button, Card, CardContent, Chip, Input, Checkbox, TextArea,
  Modal, ModalBackdrop, ModalContainer, ModalDialog, ModalHeader, ModalHeading,
  ModalCloseTrigger, ModalBody, ModalFooter
} from '@heroui/react';

export default function MenuManagement() {
  const { t } = useTranslation();
  const [menus, setMenus] = useState<MenuItem[]>([]);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<MenuItem | null>(null);
  const [view, setView] = useState<'grid' | 'list'>('grid');
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [dragOverId, setDragOverId] = useState<string | null>(null);
  const [pendingImage, setPendingImage] = useState<{ blob: Blob; previewUrl: string; filename: string } | null>(null);
  const [isDragActive, setIsDragActive] = useState(false);
  const [isCompressing, setIsCompressing] = useState(false);
  const [useUrlInput, setUseUrlInput] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const menuSchema = z.object({
    name: z.string().min(1, t('menu.nameRequired')),
    price: z.coerce.number({ message: t('menu.priceRequired') }).positive({ message: t('menu.pricePositive') }),
    category: z.string().optional(),
    image_url: z.string().optional(),
    description: z.string().optional(),
    is_active: z.boolean().default(true)
  });

  const form = useForm({
    resolver: zodResolver(menuSchema),
    defaultValues: { name: '', price: '', category: '', image_url: '', description: '', is_active: true }
  });

  const fetchMenus = async () => {
    try {
      const data = await getMenus();
      setMenus(data || []);
    } catch {
      toast.error(t('menu.cannotFetch'));
    }
  };

  useEffect(() => {
    fetchMenus();
  }, []);

  const openModal = (menu: MenuItem | null = null) => {
    setPendingImage(null);
    setUseUrlInput(false);
    if (menu) {
      setEditingItem(menu);
      form.reset({
        name: menu.name,
        price: menu.price,
        category: menu.category || '',
        image_url: menu.image_url || '',
        description: menu.description || '',
        is_active: menu.is_active !== false
      });
    } else {
      setEditingItem(null);
      form.reset({ name: '', price: '', category: '', image_url: '', description: '', is_active: true });
    }
    setIsModalOpen(true);
  };

  const onSubmit = async (data: z.infer<typeof menuSchema>) => {
    const oldImageUrl = editingItem?.image_url || '';
    let createdMenuId: string | null = null;
    try {
      if (pendingImage && !editingItem) {
        // New menu with a picked image: create the doc first (empty image),
        // upload the blob keyed by its id, then patch in the URL. On any
        // failure the new doc is rolled back below.
        createdMenuId = await addMenu({ ...data, image_url: '' });
      }

      const menuId = editingItem?.menu_id ?? createdMenuId;
      if (!menuId) throw new Error('missing menu id');

      // Images resolved in order of precedence: picked file > URL/empty.
      const imageUrl = pendingImage
        ? await uploadMenuImage(menuId, pendingImage.blob)
        : (data.image_url || '');

      if (editingItem) {
        await updateMenu(menuId, { ...data, image_url: imageUrl });
        toast.success(t('menu.updated'));
      } else if (createdMenuId) {
        await updateMenu(menuId, { image_url: imageUrl });
        toast.success(t('menu.added'));
      } else {
        await addMenu({ ...data, image_url: imageUrl });
        toast.success(t('menu.added'));
      }

      // Replacing a previously stored image removes the old blob.
      if (editingItem && pendingImage && oldImageUrl !== imageUrl) {
        await deleteMenuImage(oldImageUrl);
      }

      setIsModalOpen(false);
      fetchMenus();
    } catch (error) {
      console.error('Save menu error:', error);
      // Roll back a freshly created menu whose upload/save failed.
      if (createdMenuId) {
        await deleteMenu(createdMenuId).catch(() => {});
      }
      toast.error(t('menu.saveError'));
    } finally {
      if (pendingImage) URL.revokeObjectURL(pendingImage.previewUrl);
      setPendingImage(null);
    }
  };

  const handleFile = async (file: File | undefined | null) => {
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      toast.error(t('menu.imageSelectError'));
      return;
    }
    setIsCompressing(true);
    try {
      const { blob } = await compressImage(file);
      const previewUrl = URL.createObjectURL(blob);
      if (pendingImage) URL.revokeObjectURL(pendingImage.previewUrl);
      setPendingImage({ blob, previewUrl, filename: file.name });
    } catch {
      toast.error(t('menu.imageSelectError'));
    } finally {
      setIsCompressing(false);
    }
  };

  const handleImageDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragActive(false);
    handleFile(e.dataTransfer.files?.[0]);
  };

  const clearPendingImage = () => {
    if (pendingImage) URL.revokeObjectURL(pendingImage.previewUrl);
    setPendingImage(null);
    form.setValue('image_url', '');
  };

  const handleToggle = async (menu: MenuItem) => {
    try {
      await updateMenu(menu.menu_id, { is_active: !menu.is_active });
      fetchMenus();
    } catch {
      toast.error(t('menu.toggleError'));
    }
  };

  const handleDelete = async (id: string) => {
    if (window.confirm(t('menu.confirmDelete'))) {
      try {
        await deleteMenu(id);
        toast.success(t('menu.deleted'));
        fetchMenus();
      } catch {
        toast.error(t('menu.deleteError'));
      }
    }
  };

  const applyOrder = (next: MenuItem[]) => {
    setMenus(next);
    reorderMenus(next.map((m) => m.menu_id)).catch(() => toast.error(t('menu.reorderError')));
  };

  const moveMenu = (id: string, delta: number) => {
    const index = menus.findIndex((m) => m.menu_id === id);
    const target = index + delta;
    if (index === -1 || target < 0 || target >= menus.length) return;
    const next = [...menus];
    const [moved] = next.splice(index, 1);
    next.splice(target, 0, moved);
    applyOrder(next);
  };

  const handleDragStart = (e: React.DragEvent, id: string) => {
    setDraggingId(id);
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/plain', id);
  };

  const handleDragOver = (e: React.DragEvent, id: string) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    if (dragOverId !== id) setDragOverId(id);
  };

  const handleDrop = (e: React.DragEvent, targetId: string) => {
    e.preventDefault();
    const sourceId = draggingId ?? e.dataTransfer.getData('text/plain');
    setDraggingId(null);
    setDragOverId(null);
    if (!sourceId || sourceId === targetId) return;
    const from = menus.findIndex((m) => m.menu_id === sourceId);
    const to = menus.findIndex((m) => m.menu_id === targetId);
    if (from === -1 || to === -1) return;
    const next = [...menus];
    const [moved] = next.splice(from, 1);
    next.splice(to, 0, moved);
    applyOrder(next);
  };

  const clearDrag = () => {
    setDraggingId(null);
    setDragOverId(null);
  };

  return (
    <>
      <section>
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <h2 className="flex items-center gap-2 text-lg font-black text-[var(--pos-text)]">
            <Utensils size={20} /> {t('menu.title')}
          </h2>
          <div className="flex items-center gap-2">
            <div className="flex overflow-hidden rounded-lg border border-[var(--pos-border)] bg-white p-0.5">
              <button
                type="button"
                onClick={() => setView('grid')}
                aria-label={t('menu.gridView')}
                className={`flex h-9 items-center gap-1.5 rounded-md px-3 text-sm font-bold transition ${
                  view === 'grid' ? 'bg-[var(--pos-teal)] text-white' : 'text-[var(--pos-muted)] hover:text-[var(--pos-teal)]'
                }`}
              >
                <LayoutGrid size={15} />
                <span className="hidden sm:inline">{t('menu.gridView')}</span>
              </button>
              <button
                type="button"
                onClick={() => setView('list')}
                aria-label={t('menu.listView')}
                className={`flex h-9 items-center gap-1.5 rounded-md px-3 text-sm font-bold transition ${
                  view === 'list' ? 'bg-[var(--pos-teal)] text-white' : 'text-[var(--pos-muted)] hover:text-[var(--pos-teal)]'
                }`}
              >
                <List size={15} />
                <span className="hidden sm:inline">{t('menu.listView')}</span>
              </button>
            </div>
            <Button
              onPress={() => openModal()}
              variant="primary"
              size="md"
              className="pos-btn-primary min-h-10"
            >
              <Plus size={16} /> {t('menu.addMenu')}
            </Button>
          </div>
        </div>

        {view === 'grid' ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {menus.map(menu => {
              const isDragging = draggingId === menu.menu_id;
              const isDragOver = dragOverId === menu.menu_id;
              return (
                <Card
                  key={menu.menu_id}
                  variant="default"
                  draggable
                  onDragStart={(e) => handleDragStart(e, menu.menu_id)}
                  onDragOver={(e) => handleDragOver(e, menu.menu_id)}
                  onDrop={(e) => handleDrop(e, menu.menu_id)}
                  onDragEnd={clearDrag}
                  className={`pos-card-flat overflow-hidden transition ${
                    menu.is_active === false ? 'opacity-60' : ''
                  } ${isDragging ? 'opacity-40 ring-2 ring-[var(--pos-teal)]' : ''} ${
                    isDragOver ? 'ring-2 ring-[var(--pos-yellow)]' : ''
                  } cursor-grab active:cursor-grabbing`}
                >
                  <div className="relative flex h-36 items-center justify-center bg-[#e7ebe3]">
                    {menu.image_url ? (
                      <img src={menu.image_url} alt={menu.name} className="w-full h-full object-cover" />
                    ) : (
                      <ImageIcon size={40} className="text-[#aeb5aa]" />
                    )}
                    {menu.is_active === false && (
                      <div className="absolute inset-0 bg-black/40 flex items-center justify-center">
                        <Chip color="danger" size="sm">{t('menu.inactive')}</Chip>
                      </div>
                    )}
                    <span className="absolute left-2 top-2 flex h-6 min-w-6 items-center justify-center rounded-full bg-black/50 px-1.5 text-xs font-black text-white">
                      {menus.findIndex(m => m.menu_id === menu.menu_id) + 1}
                    </span>
                  </div>
                  <CardContent className="p-4">
                    <div className="flex justify-between items-start mb-2">
                      <h3 className="line-clamp-1 font-black text-[var(--pos-text)]">{menu.name}</h3>
                      <span className="font-black text-[var(--pos-teal)]">฿{menu.price.toLocaleString()}</span>
                    </div>
                    <div className="mt-4 flex items-center justify-between border-t border-[var(--pos-border)] pt-3">
                      <div className="flex items-center gap-1">
                        <ArrowUp
                          size={18}
                          className="cursor-pointer rounded-md p-0.5 text-[var(--pos-muted)] transition hover:bg-[var(--pos-teal-soft)] hover:text-[var(--pos-teal-dark)]"
                          onClick={() => moveMenu(menu.menu_id, -1)}
                          aria-label={t('menu.moveUp')}
                        />
                        <ArrowDown
                          size={18}
                          className="cursor-pointer rounded-md p-0.5 text-[var(--pos-muted)] transition hover:bg-[var(--pos-teal-soft)] hover:text-[var(--pos-teal-dark)]"
                          onClick={() => moveMenu(menu.menu_id, 1)}
                          aria-label={t('menu.moveDown')}
                        />
                      </div>
                      <Button
                        onPress={() => handleToggle(menu)}
                        variant="ghost"
                        size="sm"
                        className={menu.is_active !== false ? 'font-bold text-[var(--pos-teal)]' : 'font-bold text-[var(--pos-muted)]'}
                      >
                        {menu.is_active !== false ? t('menu.active') : t('menu.inactive')}
                      </Button>
                      <div className="flex gap-1">
                        <Button
                          onPress={() => openModal(menu)}
                          variant="ghost"
                          isIconOnly
                          size="sm"
                          aria-label={t('menu.edit')}
                        >
                          <Edit size={16} />
                        </Button>
                        <Button
                          onPress={() => handleDelete(menu.menu_id)}
                          variant="ghost"
                          isIconOnly
                          size="sm"
                          aria-label={t('menu.delete')}
                          className="text-[var(--pos-muted)] hover:text-red-600"
                        >
                          <Trash2 size={16} />
                        </Button>
                      </div>
                    </div>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        ) : (
          <div className="pos-card-flat overflow-hidden">
            <table className="table-like text-left">
              <thead>
                <tr>
                  <th className="w-10 px-2 text-center">{t('common.no')}</th>
                  <th className="px-3">{t('common.order')}</th>
                  <th className="px-3">{t('common.menuName')}</th>
                  <th className="px-3">{t('common.category')}</th>
                  <th className="px-3 text-right">{t('common.price')}</th>
                  <th className="px-3 text-center">{t('common.status')}</th>
                  <th className="px-3 text-right">{t('common.actions')}</th>
                </tr>
              </thead>
              <tbody>
                {menus.map(menu => (
                  <tr
                    key={menu.menu_id}
                    draggable
                    onDragStart={(e) => handleDragStart(e, menu.menu_id)}
                    onDragOver={(e) => handleDragOver(e, menu.menu_id)}
                    onDrop={(e) => handleDrop(e, menu.menu_id)}
                    onDragEnd={clearDrag}
                    className={`border-t border-[var(--pos-border)] transition ${
                      draggingId === menu.menu_id ? 'opacity-40 bg-[var(--pos-teal-soft)]' : ''
                    } ${dragOverId === menu.menu_id ? 'bg-[var(--pos-yellow)]/20' : ''}`}
                  >
                    <td className="w-10 px-2 text-center">
                      <GripVertical size={16} className="mx-auto cursor-grab text-[var(--pos-muted)]" />
                    </td>
                    <td className="px-3 text-sm font-black text-[var(--pos-text)]">
                      {menus.findIndex(m => m.menu_id === menu.menu_id) + 1}
                    </td>
                    <td className="px-3">
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-bold text-[var(--pos-text)]">{menu.name}</span>
                        {menu.is_active === false && <Chip color="danger" size="sm">{t('menu.inactive')}</Chip>}
                      </div>
                      <p className="line-clamp-1 text-xs text-[var(--pos-muted)]">{menu.description || '—'}</p>
                    </td>
                    <td className="px-3 text-sm text-[var(--pos-muted)]">{menu.category || t('common.none')}</td>
                    <td className="px-3 text-right text-sm font-black text-[var(--pos-teal)]">฿{menu.price.toLocaleString()}</td>
                    <td className="px-3 text-center">
                      <button
                        type="button"
                        onClick={() => handleToggle(menu)}
                        className={`inline-flex items-center gap-1 text-sm font-bold transition ${
                          menu.is_active !== false ? 'text-[var(--pos-teal)]' : 'text-[var(--pos-muted)]'
                        }`}
                      >
                        {menu.is_active !== false ? t('menu.active') : t('menu.inactive')}
                      </button>
                    </td>
                    <td className="px-3">
                      <div className="flex items-center justify-end gap-1">
                        <button
                          type="button"
                          onClick={() => moveMenu(menu.menu_id, -1)}
                          aria-label={t('menu.moveUp')}
                          className="rounded-md p-1 text-[var(--pos-muted)] transition hover:bg-[var(--pos-teal-soft)] hover:text-[var(--pos-teal-dark)]"
                        >
                          <ArrowUp size={15} />
                        </button>
                        <button
                          type="button"
                          onClick={() => moveMenu(menu.menu_id, 1)}
                          aria-label={t('menu.moveDown')}
                          className="rounded-md p-1 text-[var(--pos-muted)] transition hover:bg-[var(--pos-teal-soft)] hover:text-[var(--pos-teal-dark)]"
                        >
                          <ArrowDown size={15} />
                        </button>
                        <Button
                          onPress={() => openModal(menu)}
                          variant="ghost"
                          isIconOnly
                          size="sm"
                          aria-label={t('menu.edit')}
                        >
                          <Edit size={15} />
                        </Button>
                        <Button
                          onPress={() => handleDelete(menu.menu_id)}
                          variant="ghost"
                          isIconOnly
                          size="sm"
                          aria-label={t('menu.delete')}
                          className="text-[var(--pos-muted)] hover:text-red-600"
                        >
                          <Trash2 size={15} />
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {menus.length === 0 && (
              <p className="py-10 text-center text-[var(--pos-muted)]">{t('menu.noData')}</p>
            )}
          </div>
        )}
      </section>

      <Modal isOpen={isModalOpen} onOpenChange={setIsModalOpen}>
        <ModalBackdrop />
        <ModalContainer placement="center">
          <ModalDialog>
            <ModalHeader className="d-flex flex-row justify-between">
              <ModalHeading>{editingItem ? t('menu.editTitle') : t('menu.addTitle')}</ModalHeading>
              <ModalCloseTrigger />
            </ModalHeader>
            <form onSubmit={form.handleSubmit(onSubmit)}>
              <ModalBody className="space-y-4">
                <div>
                  <label className="mb-1 block text-sm font-bold text-[var(--pos-muted)]">{t('menu.nameLabel')}</label>
                  <Input {...form.register('name')} fullWidth className="pos-input" />
                  {form.formState.errors.name && <p className="text-red-500 text-xs mt-1">{form.formState.errors.name.message}</p>}
                </div>

                <div>
                  <label className="mb-1 block text-sm font-bold text-[var(--pos-muted)]">{t('menu.descriptionLabel')}</label>
                  <TextArea {...form.register('description')} rows={2} fullWidth className="pos-input resize-none" placeholder={t('menu.descriptionPlaceholder')} />
                </div>

                <div>
                  <label className="mb-1 block text-sm font-bold text-[var(--pos-muted)]">{t('menu.priceLabel')}</label>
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
                  <label className="mb-1 block text-sm font-bold text-[var(--pos-muted)]">{t('menu.imageChooseLabel')}</label>

                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => handleFile(e.target.files?.[0])}
                  />

                  {pendingImage ? (
                    <div className="relative overflow-hidden rounded-lg border border-[var(--pos-border)]">
                      <img src={pendingImage.previewUrl} alt="" className="h-40 w-full object-cover" />
                      <Button
                        variant="ghost"
                        isIconOnly
                        onPress={clearPendingImage}
                        aria-label={t('menu.imageRemove')}
                        className="absolute right-2 top-2 min-h-8 min-w-8 rounded-lg bg-black/50 text-white"
                      >
                        <X size={16} />
                      </Button>
                      {isCompressing && (
                        <span className="absolute bottom-0 left-0 right-0 bg-black/40 px-2 py-1 text-xs font-semibold text-white">
                          {t('menu.imageCompressing')}
                        </span>
                      )}
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      onDragOver={(e) => { e.preventDefault(); setIsDragActive(true); }}
                      onDragLeave={() => setIsDragActive(false)}
                      onDrop={handleImageDrop}
                      onDragEnter={(e) => { e.preventDefault(); setIsDragActive(true); }}
                      className={`flex w-full flex-col items-center justify-center gap-1 rounded-lg border-2 border-dashed px-4 py-6 text-center transition ${
                        isDragActive
                          ? 'border-[var(--pos-teal)] bg-[var(--pos-teal-soft)]'
                          : 'border-[var(--pos-border)] bg-[#f7f8f3] hover:border-[var(--pos-teal)]'
                      }`}
                    >
                      <Upload size={22} className="text-[var(--pos-muted)]" />
                      <span className="text-sm font-bold text-[var(--pos-text)]">{t('menu.imageDragDrop')}</span>
                      <span className="text-xs text-[var(--pos-muted)]">{t('menu.imageChoose')}</span>
                    </button>
                  )}

                  {!pendingImage && (
                    <button
                      type="button"
                      onClick={() => setUseUrlInput((v) => !v)}
                      className="mt-1.5 text-xs font-semibold text-[var(--pos-muted)] underline hover:text-[var(--pos-teal)]"
                    >
                      {t('menu.imageOrUseUrl')}
                    </button>
                  )}

                  {useUrlInput && !pendingImage && (
                    <Input {...form.register('image_url')} fullWidth placeholder="https://..." className="pos-input mt-2" />
                  )}
                </div>

                <div>
                  <label className="mb-1 block text-sm font-bold text-[var(--pos-muted)]">{t('menu.categoryLabel')}</label>
                  <Input {...form.register('category')} fullWidth placeholder={t('menu.categoryPlaceholder')} className="pos-input" />
                </div>

                <div className="flex items-center gap-2 pt-2">
                  <Controller
                    name="is_active"
                    control={form.control}
                    render={({ field: { value, onChange } }) => (
                      <Checkbox isSelected={!!value} onChange={onChange}>{t('menu.enableImmediately')}</Checkbox>
                    )}
                  />
                </div>
              </ModalBody>
              <ModalFooter>
                <Button type="button" variant="secondary" onPress={() => setIsModalOpen(false)}>
                  {t('menu.cancel')}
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
