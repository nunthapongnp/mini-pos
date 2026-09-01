import { create } from 'zustand';
import type { AuthUser, CartState, OnlineState, ShiftState, CartItem, Shift } from '../types';

// Auth Store
export const useAuthStore = create<AuthUser>((set) => ({
  user: null,
  userProfile: null,
  loading: true,
  setUser: (user) => set({ user }),
  setUserProfile: (userProfile) => set({ userProfile }),
  setLoading: (loading) => set({ loading }),
  logout: () => set({ user: null, userProfile: null }),
}));

// Cart Store
export const useCartStore = create<CartState>((set, get) => ({
  items: [],
  discount: 0,
  addItem: (menuItem) => {
    const items = get().items;
    const existing = items.find((i) => i.menu_id === menuItem.menu_id);
    if (existing) {
      set({
        items: items.map((i) =>
          i.menu_id === menuItem.menu_id ? { ...i, qty: i.qty + 1 } : i
        ),
      });
    } else {
      set({ items: [...items, { ...menuItem, qty: 1 }] });
    }
  },
  removeItem: (menuId) => {
    set({ items: get().items.filter((i) => i.menu_id !== menuId) });
  },
  updateQty: (menuId, qty) => {
    if (qty <= 0) {
      set({ items: get().items.filter((i) => i.menu_id !== menuId) });
    } else {
      set({
        items: get().items.map((i) =>
          i.menu_id === menuId ? { ...i, qty } : i
        ),
      });
    }
  },
  setDiscount: (discount) => set({ discount }),
  clearCart: () => set({ items: [], discount: 0 }),
  getSubtotal: () => get().items.reduce((sum, i) => sum + i.price * i.qty, 0),
  getNetTotal: () => {
    const subtotal = get().items.reduce((sum, i) => sum + i.price * i.qty, 0);
    return Math.max(0, subtotal - get().discount);
  },
}));

// Shift Store
export const useShiftStore = create<ShiftState>((set) => ({
  currentShift: null,
  isOpen: false,
  setCurrentShift: (shift: Shift) => set({ currentShift: shift, isOpen: !!shift && shift.status === 'active' }),
  clearShift: () => set({ currentShift: null, isOpen: false }),
}));

// Online Status Store
export const useOnlineStore = create<OnlineState>((set) => ({
  isOnline: navigator.onLine,
  setOnline: (status) => set({ isOnline: status }),
}));
