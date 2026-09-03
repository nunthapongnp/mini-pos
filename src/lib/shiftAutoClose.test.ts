import { describe, it, expect } from 'vitest';
import {
  shouldAutoCloseShift,
  computeShiftClosingCash,
} from './shiftAutoClose';
import type { Transaction } from '../types';

const d = (y: number, m: number, day: number, h = 0, min = 0, s = 0) =>
  new Date(y, m, day, h, min, s);

describe('shouldAutoCloseShift', () => {
  it('does not auto-close a shift opened and checked the same calendar day', () => {
    const openedAt = d(2026, 8, 2, 18, 0);
    const now = d(2026, 8, 2, 21, 30);
    const r = shouldAutoCloseShift(openedAt, now);
    expect(r.shouldAutoClose).toBe(false);
  });

  it('auto-closes a shift opened yesterday and checked today, closing at midnight after the opening day', () => {
    const openedAt = d(2026, 8, 2, 18, 0);
    const now = d(2026, 8, 3, 9, 0);
    const r = shouldAutoCloseShift(openedAt, now);
    expect(r.shouldAutoClose).toBe(true);
    expect(r.closedAt.getTime()).toBe(d(2026, 8, 3, 0, 0, 0).getTime());
  });

  it('auto-closes when midnight has just passed', () => {
    const openedAt = d(2026, 8, 2, 23, 50);
    const now = d(2026, 8, 3, 0, 10);
    const r = shouldAutoCloseShift(openedAt, now);
    expect(r.shouldAutoClose).toBe(true);
    expect(r.closedAt.getTime()).toBe(d(2026, 8, 3, 0, 0, 0).getTime());
  });

  it('closes a shift left open for several days at the midnight after its opening day', () => {
    const openedAt = d(2026, 8, 2, 9, 0);
    const now = d(2026, 8, 6, 10, 0);
    const r = shouldAutoCloseShift(openedAt, now);
    expect(r.shouldAutoClose).toBe(true);
    expect(r.closedAt.getTime()).toBe(d(2026, 8, 3, 0, 0, 0).getTime());
  });

  it('handles month rollover', () => {
    const openedAt = d(2026, 7, 31, 20, 0);
    const now = d(2026, 8, 1, 8, 0);
    const r = shouldAutoCloseShift(openedAt, now);
    expect(r.shouldAutoClose).toBe(true);
    expect(r.closedAt.getTime()).toBe(d(2026, 8, 1, 0, 0, 0).getTime());
  });
});

describe('computeShiftClosingCash', () => {
  it('computes zero for an empty transaction list', () => {
    expect(computeShiftClosingCash([])).toEqual({
      system_calculated_cash: 0,
      total_transfer: 0,
    });
  });

  it('splits cash and transfer totals', () => {
    const txs = [
      { payment_method: 'cash', net_total: 100 },
      { payment_method: 'cash', net_total: 50 },
      { payment_method: 'transfer', net_total: 200 },
    ] as Transaction[];
    expect(computeShiftClosingCash(txs)).toEqual({
      system_calculated_cash: 150,
      total_transfer: 200,
    });
  });

  it('ignores transactions without a net_total', () => {
    const txs = [
      { payment_method: 'cash' },
      { payment_method: 'cash', net_total: 10 },
      { payment_method: 'transfer', net_total: 20 },
    ] as Transaction[];
    expect(computeShiftClosingCash(txs)).toEqual({
      system_calculated_cash: 10,
      total_transfer: 20,
    });
  });
});
