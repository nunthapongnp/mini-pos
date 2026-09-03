import { useState, useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useShiftStore, useCartStore } from '../stores';
import { getMenus } from '../lib/firestore';
import { ChevronRight, ImageIcon, Minus, Plus, Search, Trash2 } from 'lucide-react';
import { Button, Input, Spinner } from '@heroui/react';
import type { MenuItem, CartItem } from '../types';

const FALLBACK_CATEGORY = 'Uncategorized';

export default function POS() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const isOpen = useShiftStore((state) => state.isOpen);
  const { items, addItem, removeItem, updateQty, clearCart, getSubtotal } = useCartStore();

  const [menus, setMenus] = useState<MenuItem[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('all');
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    const fetchMenus = async () => {
      try {
        setIsLoading(true);
        const data = await getMenus();
        setMenus(data.filter((m) => m.is_active));
      } catch (error) {
        console.error('Error fetching menus:', error);
      } finally {
        setIsLoading(false);
      }
    };
    fetchMenus();
  }, []);

  const categoryOptions = useMemo(() => {
    const counts = menus.reduce<Record<string, number>>((acc, menu) => {
      const key = menu.category || FALLBACK_CATEGORY;
      acc[key] = (acc[key] || 0) + 1;
      return acc;
    }, {});

    return [
      { id: 'all', label: t('pos.allMenu'), count: menus.length },
      ...Object.entries(counts).map(([label, count]) => ({ id: label, label, count })),
    ];
  }, [menus, t]);

  const filteredMenus = useMemo(() => {
    return menus.filter((menu) => {
      const matchesSearch = !searchQuery || menu.name.toLowerCase().includes(searchQuery.toLowerCase());
      const matchesCategory = selectedCategory === 'all' || (menu.category || FALLBACK_CATEGORY) === selectedCategory;
      return matchesSearch && matchesCategory;
    });
  }, [menus, searchQuery, selectedCategory]);

  const totalItems = items.reduce((acc, item) => acc + item.qty, 0);
  const subtotal = getSubtotal();
  const handleCheckout = () => {
    if (items.length > 0) {
      navigate('/checkout');
    }
  };

  const handleAddToCart = (menu: MenuItem) => {
    const cartItem: CartItem = {
      menu_id: menu.menu_id,
      name: menu.name,
      price: menu.price,
      image_url: menu.image_url,
      qty: 1,
    };
    addItem(cartItem);
  };

  if (!isOpen) {
    return (
      <div className="flex h-full w-full items-center justify-center bg-[#f3f4ef] p-6">
        <div className="max-w-md p-8 text-center">
          <h1 className="mb-2 text-2xl font-black text-[var(--pos-muted)]">{t('pos.storeClosed')}</h1>
          <p className="text-[var(--pos-muted)]">{t('pos.openStoreToSell')}</p>
        </div>
      </div>
    );
  }

  return (
    <div className="flex h-full min-h-0 w-full flex-col overflow-scroll bg-[#f3f4ef] lg:flex-row">
      <section className="flex min-w-0 flex-1 flex-col">
        <header className="flex flex-col gap-2 border-b border-[var(--pos-border)] bg-[#f3f4ef]/90 p-3 lg:gap-3 lg:p-5">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="text-sm font-semibold text-[var(--pos-muted)]">{t('pos.chooseMenu')}</p>
              <h2 className="text-2xl font-black text-[var(--pos-text)]">{t('pos.foodMenu')}</h2>
              <p className="text-sm font-medium text-[var(--pos-muted)]">{t('pos.availableDishes', { count: filteredMenus.length })}</p>
            </div>
            <div className="relative w-full sm:max-w-sm">
              <Search className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-[var(--pos-muted)]" />
              <Input
                type="search"
                placeholder={t('pos.searchDishes')}
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                fullWidth
                className="pos-input pl-11"
              />
            </div>
          </div>

          <div className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1">
            {categoryOptions.map((category) => (
              <button
                key={category.id}
                type="button"
                onClick={() => setSelectedCategory(category.id)}
                className={`flex shrink-0 items-center gap-1.5 rounded-full border px-3 py-1.5 text-sm font-bold transition ${
                  selectedCategory === category.id
                    ? 'border-[var(--pos-yellow)] bg-[var(--pos-yellow)] text-[#141712]'
                    : 'border-[var(--pos-border)] bg-[#f7f8f3] text-[var(--pos-text)] hover:border-[var(--pos-teal)]'
                }`}
              >
                {category.label}
                <span className="rounded-full bg-black/10 px-1.5 py-0.5 text-xs leading-none">{category.count}</span>
              </button>
            ))}
          </div>
        </header>

        <div className="min-h-0 flex-1 overflow-y-auto p-3 lg:p-5">
          {isLoading ? (
            <div className="flex h-full items-center justify-center">
              <Spinner color="accent" size="lg" />
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 lg:gap-4">
              {filteredMenus.map((menu, index) => (
                <button
                  key={menu.menu_id}
                  type="button"
                  onClick={() => handleAddToCart(menu)}
                  className="pos-card-flat group flex min-h-[220px] flex-col overflow-hidden text-left transition hover:-translate-y-0.5 hover:shadow-[0_18px_45px_rgba(18,43,36,0.12)] lg:min-h-[280px]"
                >
                  <div className="relative aspect-[1.55] overflow-hidden bg-[#e7ebe3]">
                    {menu.image_url ? (
                      <img src={menu.image_url} alt={menu.name} className="h-full w-full object-cover transition duration-300 group-hover:scale-[1.03]" />
                    ) : (
                      <div className="flex h-full w-full items-center justify-center text-[#aeb5aa]">
                        <ImageIcon size={34} />
                      </div>
                    )}
                    {/*{index % 5 === 0 && (
                      <span className="absolute right-3 top-3 rounded-full bg-[#4d5bd7] px-3 py-1 text-xs font-bold text-white">
                        Popular
                      </span>
                    )}*/}
                  </div>
                  <div className="flex flex-1 flex-col p-4">
                    <div className="flex items-start justify-between gap-3">
                      <h3 className="line-clamp-2 text-lg font-black leading-tight text-[var(--pos-text)]">{menu.name}</h3>
                      <span className="rounded-lg bg-[var(--pos-teal-soft)] px-2.5 py-1 text-xs font-bold text-[var(--pos-teal-dark)]">
                        {menu.category || t('pos.menu')}
                      </span>
                    </div>
                    <p className="mt-3 line-clamp-2 min-h-10 text-sm text-[var(--pos-muted)]">
                      {menu.description || t('pos.addToOrder')}
                    </p>
                    <div className="mt-auto flex items-center justify-between pt-4">
                      <span className="text-xl font-black text-[var(--pos-teal)]">฿{menu.price.toLocaleString()}</span>
                    </div>
                  </div>
                </button>
              ))}

              {filteredMenus.length === 0 && !isLoading && (
                <div className="pos-card-flat col-span-full py-16 text-center text-[var(--pos-muted)]">
                  {t('pos.noMenuFound')}
                </div>
              )}
            </div>
          )}
        </div>
      </section>

      <aside className="flex w-full shrink-0 flex-col border-t border-[var(--pos-border)] bg-white lg:w-[30%] lg:border-l lg:border-t-0">
        <div className="border-b border-[var(--pos-border)] p-3 lg:p-5">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs font-semibold text-[var(--pos-muted)]">{t('pos.orderDetail')}</p>
              <h2 className="text-xl font-black text-[var(--pos-text)]">{t('pos.currentOrder')}</h2>
            </div>
            <span className="queue-badge">{totalItems || 0}</span>
          </div>
        </div>

        <div className="min-h-[180px] flex-1 overflow-y-auto p-3 lg:min-h-[260px] lg:p-5">
          {items.length === 0 ? (
            <div className="flex h-full min-h-[180px] flex-col items-center justify-center rounded-lg border border-dashed border-[var(--pos-border)] bg-[#f7f8f3] text-center text-[var(--pos-muted)]">
              <p className="font-bold text-[var(--pos-text)]">{t('pos.noItems')}</p>
              <p className="mt-1 text-xs">{t('pos.selectMenuLeft')}</p>
            </div>
          ) : (
            <div className="space-y-3">
              {items.map((item) => (
                <div key={item.menu_id} className="pos-card-flat flex gap-3 p-3">
                  {/*<div className="h-16 w-16 shrink-0 overflow-hidden rounded-lg bg-[#e7ebe3]">
                    {item.image_url ? (
                      <img src={item.image_url} alt={item.name} className="h-full w-full object-cover" />
                    ) : (
                      <div className="flex h-full w-full items-center justify-center text-[#aeb5aa]">
                        <ImageIcon size={20} />
                      </div>
                    )}
                  </div>*/}
                  <div className="min-w-0 flex-1">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <h4 className="line-clamp-2 font-bold leading-snug text-[var(--pos-text)]">{item.name}</h4>
                        <p className="mt-1 text-sm text-[var(--pos-muted)]">฿{item.price.toLocaleString()}</p>
                      </div>
                      <Button
                        variant="ghost"
                        size="sm"
                        isIconOnly
                        onPress={() => removeItem(item.menu_id)}
                        className="min-h-8 min-w-8 rounded-lg text-red-500"
                        aria-label={t('pos.removeItem')}
                      >
                        <Trash2 size={16} />
                      </Button>
                    </div>

                    <div className="mt-3 flex items-center justify-between">
                      <div className="flex items-center rounded-lg bg-[#f0f1ec] p-1">
                        <Button
                          variant="ghost"
                          size="sm"
                          isIconOnly
                          onPress={() => updateQty(item.menu_id, item.qty - 1)}
                          className="min-h-8 min-w-8 rounded-md bg-white text-[var(--pos-teal)]"
                          aria-label={t('pos.decreaseQty')}
                        >
                          <Minus size={15} />
                        </Button>
                        <span className="w-9 text-center font-black">{item.qty}</span>
                        <Button
                          variant="ghost"
                          size="sm"
                          isIconOnly
                          onPress={() => updateQty(item.menu_id, item.qty + 1)}
                          className="min-h-8 min-w-8 rounded-md bg-white text-[var(--pos-teal)]"
                          aria-label={t('pos.increaseQty')}
                        >
                          <Plus size={15} />
                        </Button>
                      </div>
                      <span className="font-black text-[var(--pos-text)]">฿{(item.price * item.qty).toLocaleString()}</span>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="border-t border-[var(--pos-border)] bg-[#f7f8f3] p-3 lg:p-5">
          <div className="mb-4 space-y-2">
            <div className="flex items-center justify-between text-sm font-semibold text-[var(--pos-muted)]">
              <span>{t('common.items')} ({totalItems})</span>
              <span>฿{subtotal.toLocaleString()}</span>
            </div>
            <div className="flex items-center justify-between border-t border-[var(--pos-border)] pt-3">
              <span className="text-lg font-black text-[var(--pos-text)]">{t('common.total')}</span>
              <span className="text-2xl font-black text-[var(--pos-text)]">฿{subtotal.toLocaleString()}</span>
            </div>
          </div>

          <div className="grid grid-cols-[1fr_2fr] gap-2 lg:gap-3">
            <Button
              variant="secondary"
              onPress={clearCart}
              isDisabled={items.length === 0}
              className="pos-btn-soft min-h-10 lg:min-h-12"
            >
              {t('pos.clear')}
            </Button>
            <Button
              variant="primary"
              onPress={handleCheckout}
              isDisabled={items.length === 0}
              className="pos-btn-primary min-h-10 lg:min-h-12"
            >
              {t('pos.checkout')} <ChevronRight size={18} />
            </Button>
          </div>
        </div>
      </aside>
    </div>
  );
}
