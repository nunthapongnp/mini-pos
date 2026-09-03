import {
  collection,
  doc,
  getDoc,
  getDocs,
  addDoc,
  updateDoc,
  query,
  where,
  orderBy,
  Timestamp,
  onSnapshot,
  deleteDoc,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import { db } from './firebase';
import type {
  Branch,
  Expense,
  MenuItem,
  Shift,
  Transaction,
  UserProfile,
} from '../types';
import {
  shouldAutoCloseShift,
  computeShiftClosingCash,
} from './shiftAutoClose';

// ==================== Users ====================
export const getUserProfile = async (uid: string): Promise<UserProfile | null> => {
  const snap = await getDoc(doc(db, 'users', uid));
  return snap.exists() ? ({ uid: snap.id, ...snap.data() } as UserProfile) : null;
};

// ==================== Branches ====================
export const getBranch = async (branchId: string): Promise<Branch | null> => {
  const snap = await getDoc(doc(db, 'branches', branchId));
  return snap.exists() ? ({ branch_id: snap.id, ...snap.data() } as Branch) : null;
};

export const getBranches = async (): Promise<Branch[]> => {
  const snap = await getDocs(collection(db, 'branches'));
  return snap.docs.map((d) => ({ branch_id: d.id, ...d.data() }) as Branch);
};

export const addBranch = async (data: Partial<Branch>): Promise<string> => {
  const ref = await addDoc(collection(db, 'branches'), data);
  return ref.id;
};

export const updateBranch = async (branchId: string, data: Partial<Branch>) => {
  await updateDoc(doc(db, 'branches', branchId), data);
};

export const deleteBranch = async (branchId: string) => {
  // Cascade-delete all data tied to this branch: shifts, transactions, expenses.
  // Firestore write batches are capped at 500 ops, so delete in chunks.
  const collectionsToClear = ['shifts', 'transactions', 'expenses'] as const;
  const BATCH_SIZE = 400;

  for (const col of collectionsToClear) {
    const q = query(collection(db, col), where('branch_id', '==', branchId));
    const snap = await getDocs(q);
    const ids = snap.docs.map((d) => d.id);
    for (let i = 0; i < ids.length; i += BATCH_SIZE) {
      const chunk = ids.slice(i, i + BATCH_SIZE);
      const batch = writeBatch(db);
      for (const id of chunk) {
        batch.delete(doc(db, col, id));
      }
      if (chunk.length > 0) await batch.commit();
    }
  }

  await deleteDoc(doc(db, 'branches', branchId));
};

// ==================== Menus ====================
const sortMenusByOrder = (menus: MenuItem[]): MenuItem[] =>
  [...menus].sort((a, b) => (a.sort_order ?? Number.MAX_SAFE_INTEGER) - (b.sort_order ?? Number.MAX_SAFE_INTEGER));

export const getMenus = async (): Promise<MenuItem[]> => {
  const snap = await getDocs(collection(db, 'menus'));
  return sortMenusByOrder(snap.docs.map((d) => ({ menu_id: d.id, ...d.data() }) as MenuItem));
};

export const addMenu = async (data: Partial<MenuItem>): Promise<string> => {
  const menus = await getMenus();
  const nextOrder = menus.length > 0
    ? Math.max(...menus.map((m) => m.sort_order ?? 0)) + 1
    : 0;
  const ref = await addDoc(collection(db, 'menus'), { ...data, sort_order: nextOrder });
  return ref.id;
};

export const updateMenu = async (menuId: string, data: Partial<MenuItem>) => {
  await updateDoc(doc(db, 'menus', menuId), data);
};

export const deleteMenu = async (menuId: string) => {
  await deleteDoc(doc(db, 'menus', menuId));
};

export const reorderMenus = async (orderedIds: string[]) => {
  const batch = writeBatch(db);
  orderedIds.forEach((id, index) => {
    const ref = doc(db, 'menus', id);
    batch.update(ref, { sort_order: index });
  });
  await batch.commit();
};

// ==================== Shifts ====================
export const getActiveShift = async (branchId: string): Promise<Shift | null> => {
  const q = query(
    collection(db, 'shifts'),
    where('branch_id', '==', branchId),
    where('status', '==', 'active')
  );
  const snap = await getDocs(q);
  if (snap.empty) return null;
  const d = snap.docs[0];
  return { shift_id: d.id, ...d.data() } as Shift;
};

export const openShift = async ({
  branchId,
  userId,
  startingCash,
}: {
  branchId: string;
  userId: string;
  startingCash: number;
}): Promise<{ shift_id: string }> => {
  const ref = await addDoc(collection(db, 'shifts'), {
    branch_id: branchId,
    opened_by: userId,
    opened_at: Timestamp.now(),
    closed_at: null,
    status: 'active',
    starting_cash: startingCash,
    system_calculated_cash: 0,
    actual_cash: 0,
    total_transfer: 0,
  });
  return { shift_id: ref.id };
};

export const closeShift = async (shiftId: string, data: object = {}) => {
  await closeShiftAt(shiftId, Timestamp.now(), data);
};

/** Close a shift at an explicit timestamp (used for auto-close at midnight). */
const closeShiftAt = async (
  shiftId: string,
  closedAt: Timestamp | Date,
  data: object = {},
) => {
  await updateDoc(doc(db, 'shifts', shiftId), {
    status: 'closed',
    closed_at:
      closedAt instanceof Date ? Timestamp.fromDate(closedAt) : closedAt,
    ...data,
  });
};

const toDate = (value: Date | Timestamp | null | undefined): Date | null =>
  value == null
    ? null
    : value instanceof Date
      ? value
      : 'toDate' in value && typeof value.toDate === 'function'
        ? value.toDate()
        : null;

/**
 * If the given active shift has crossed midnight, close it at that midnight
 * with the cash/transfer totals from its transactions up to midnight, and
 * mark it `auto_closed`. Returns true when a close happened.
 */
export const autoCloseStaleShift = async (shift: Shift): Promise<boolean> => {
  const openedAt = toDate(shift.opened_at);
  if (!openedAt) return false;

  const { shouldAutoClose, closedAt } = shouldAutoCloseShift(
    openedAt,
    new Date(),
  );
  if (!shouldAutoClose) return false;

  const txs = await getTransactionsByShift(shift.shift_id);
  const upToMidnight = txs.filter((tx) => {
    const ts = toDate(tx.timestamp);
    return ts ? ts.getTime() <= closedAt.getTime() : true;
  });
  const { system_calculated_cash, total_transfer } =
    computeShiftClosingCash(upToMidnight);

  await closeShiftAt(shift.shift_id, closedAt, {
    auto_closed: true,
    system_calculated_cash,
    total_transfer,
    actual_cash: 0,
  });
  return true;
};

export const subscribeShift = (branchId: string, callback: (shift: Shift | null) => void): Unsubscribe => {
  const q = query(
    collection(db, 'shifts'),
    where('branch_id', '==', branchId),
    where('status', '==', 'active')
  );
  return onSnapshot(q, (snap) => {
    if (snap.empty) {
      callback(null);
    } else {
      const d = snap.docs[0];
      callback({ shift_id: d.id, ...d.data() } as Shift);
    }
  });
};

// ==================== Transactions ====================
export const createTransaction = async (data: Omit<Transaction, 'tx_id'>): Promise<string> => {
  const ref = await addDoc(collection(db, 'transactions'), {
    ...data,
    timestamp: Timestamp.now(),
  });
  return ref.id;
};

export const getTransactionsByShift = async (shiftId: string): Promise<Transaction[]> => {
  const q = query(
    collection(db, 'transactions'),
    where('shift_id', '==', shiftId),
    orderBy('timestamp', 'desc')
  );
  const snap = await getDocs(q);
  return snap.docs.map((d) => ({ tx_id: d.id, ...d.data() }) as Transaction);
};

export const getTransactionsByBranch = async (
  branchId: string,
  startDate: Date,
  endDate: Date
): Promise<Transaction[]> => {
  const q = query(
    collection(db, 'transactions'),
    where('branch_id', '==', branchId),
    where('timestamp', '>=', Timestamp.fromDate(startDate)),
    where('timestamp', '<=', Timestamp.fromDate(endDate)),
    orderBy('timestamp', 'desc')
  );
  const snap = await getDocs(q);
  return snap.docs.map((d) => ({ tx_id: d.id, ...d.data() }) as Transaction);
};

export const subscribeTransactionsByBranch = (
  branchId: string,
  startDate: Date,
  endDate: Date,
  callback: (data: Transaction[]) => void
): Unsubscribe => {
  const q = query(
    collection(db, 'transactions'),
    where('branch_id', '==', branchId),
    where('timestamp', '>=', Timestamp.fromDate(startDate)),
    where('timestamp', '<=', Timestamp.fromDate(endDate)),
    orderBy('timestamp', 'desc')
  );
  return onSnapshot(q, (snap) => {
    callback(snap.docs.map((d) => ({ tx_id: d.id, ...d.data() }) as Transaction));
  });
};

export const subscribeTransactions = (
  shiftId: string,
  callback: (data: Transaction[]) => void
): Unsubscribe => {
  const q = query(
    collection(db, 'transactions'),
    where('shift_id', '==', shiftId),
    orderBy('timestamp', 'desc')
  );
  return onSnapshot(q, (snap) => {
    callback(snap.docs.map((d) => ({ tx_id: d.id, ...d.data() }) as Transaction));
  });
};

export const updateTransaction = async (txId: string, data: Partial<Transaction>) => {
  await updateDoc(doc(db, 'transactions', txId), data);
};

// ==================== Expenses ====================
export const addExpense = async (data: Omit<Expense, 'expense_id'>) => {
  const ref = await addDoc(collection(db, 'expenses'), {
    ...data,
    expense_date: data.expense_date instanceof Date ? Timestamp.fromDate(data.expense_date) : data.expense_date,
  });
  return ref.id;
};

export const getExpensesByBranch = async (
  branchId: string,
  startDate: Date,
  endDate: Date
): Promise<Expense[]> => {
  const q = query(
    collection(db, 'expenses'),
    where('branch_id', '==', branchId),
    where('expense_date', '>=', Timestamp.fromDate(startDate)),
    where('expense_date', '<=', Timestamp.fromDate(endDate)),
    orderBy('expense_date', 'desc')
  );
  const snap = await getDocs(q);
  return snap.docs.map((d) => ({ expense_id: d.id, ...d.data() }) as Expense);
};

export const deleteExpense = async (expenseId: string) => {
  await deleteDoc(doc(db, 'expenses', expenseId));
};

// ==================== Shifts by Branch (for Dashboard) ====================
export const getShiftsByBranch = async (
  branchId: string,
  startDate: Date,
  endDate: Date
): Promise<Shift[]> => {
  const q = query(
    collection(db, 'shifts'),
    where('branch_id', '==', branchId),
    where('opened_at', '>=', Timestamp.fromDate(startDate)),
    where('opened_at', '<=', Timestamp.fromDate(endDate)),
    orderBy('opened_at', 'desc')
  );
  const snap = await getDocs(q);
  return snap.docs.map((d) => ({ shift_id: d.id, ...d.data() }) as Shift);
};
