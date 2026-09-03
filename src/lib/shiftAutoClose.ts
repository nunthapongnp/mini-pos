import type { Transaction } from '../types';

export interface AutoCloseInfo {
  shouldAutoClose: boolean;
  /** The midnight (start-of-day) after the shift's opening day. */
  closedAt: Date;
}

const startOfDay = (date: Date): Date =>
  new Date(date.getFullYear(), date.getMonth(), date.getDate());

/**
 * A shift is auto-closed once its calendar day has rolled over while it is
 * still active. `closedAt` is always the midnight after the day it opened.
 */
export function shouldAutoCloseShift(openedAt: Date, now: Date): AutoCloseInfo {
  const opened = startOfDay(openedAt);
  const today = startOfDay(now);
  return {
    shouldAutoClose: opened.getTime() < today.getTime(),
    // Start of the next calendar day (DST-safe; "+24h" would drift on TZ changes).
    closedAt: new Date(opened.getFullYear(), opened.getMonth(), opened.getDate() + 1),
  };
}

/**
 * System-calculated closing values from a shift's transactions, matching the
 * Summary report: cash vs transfer sums over `net_total`.
 */
export function computeShiftClosingCash(
  transactions: Transaction[],
): { system_calculated_cash: number; total_transfer: number } {
  let system_calculated_cash = 0;
  let total_transfer = 0;
  for (const tx of transactions) {
    const amount = tx.net_total ?? 0;
    if (tx.payment_method === 'transfer') {
      total_transfer += amount;
    } else {
      system_calculated_cash += amount;
    }
  }
  return { system_calculated_cash, total_transfer };
}
