import type { User } from 'firebase/auth';
import type { Timestamp } from 'firebase/firestore';

export type Role = 'admin' | 'owner' | 'employee';

export interface UserProfile {
  uid?: string;
  role: Role;
  branch_id: string;
  name?: string;
  email?: string;
  created_at?: Date | Timestamp;
}

export interface MenuItem {
  menu_id: string;
  name: string;
  price: number;
  image_url?: string;
  is_active: boolean;
  category?: string;
  description?: string;
  sort_order?: number;
}

export interface Branch {
  branch_id: string;
  name: string;
  branch_prefix: string;
  promptpay_no?: string;
}

export interface CartItem {
  menu_id: string;
  name: string;
  price: number;
  image_url?: string;
  qty: number;
}

export interface Shift {
  shift_id: string;
  branch_id: string;
  opened_by?: string;
  opened_at?: Date | Timestamp;
  closed_at?: Date | Timestamp | null;
  status: 'active' | 'closed';
  starting_cash: number;
  system_calculated_cash?: number;
  actual_cash?: number;
  total_transfer?: number;
  [key: string]: unknown;
}

export interface TransactionItem {
  menu_id: string;
  name: string;
  qty: number;
  price: number;
}

export interface Transaction {
  tx_id: string;
  shift_id?: string;
  branch_id?: string;
  queue_number?: string;
  timestamp?: Date | Timestamp;
  payment_method: 'cash' | 'transfer';
  status: 'completed' | 'served' | 'cancelled';
  items?: TransactionItem[];
  subtotal?: number;
  discount?: number;
  net_total?: number;
  [key: string]: unknown;
}

export interface Expense {
  expense_id: string;
  branch_id?: string;
  category_type: 'fixed' | 'recurring' | 'people' | string;
  amount: number;
  note?: string;
  expense_date?: Date | Timestamp;
  [key: string]: unknown;
}

export interface AuthUser {
  user: User | null;
  userProfile: UserProfile | null;
  loading: boolean;
  setUser: (user: User | null) => void;
  setUserProfile: (profile: UserProfile | null) => void;
  setLoading: (loading: boolean) => void;
  logout: () => void;
}

export interface CartState {
  items: CartItem[];
  discount: number;
  addItem: (menuItem: CartItem) => void;
  removeItem: (menuId: string) => void;
  updateQty: (menuId: string, qty: number) => void;
  setDiscount: (discount: number) => void;
  clearCart: () => void;
  getSubtotal: () => number;
  getNetTotal: () => number;
}

export interface ShiftState {
  currentShift: Shift | null;
  isOpen: boolean;
  setCurrentShift: (shift: Shift) => void;
  clearShift: () => void;
}

export interface OnlineState {
  isOnline: boolean;
  setOnline: (status: boolean) => void;
}
