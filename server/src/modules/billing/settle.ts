// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import { uuidv7 } from '@clinic/shared';

export interface OpenBill {
  id: string;
  total: number;
}

/** One stretch of received money. Without a bill it is an advance. */
export interface Money {
  id: string;
  billId: string | null;
  amount: number;
  /** The part already given back. Only an advance can have one. */
  refunded: number;
  /** Set when this was split off another row, whose receipt it shares. */
  splitFrom?: string;
}

/**
 * Decides which bill each rupee pays, so that a patient never owes money and has an
 * advance at the same time. First, money a bill no longer needs becomes an advance.
 * Then advances pay the bills in the order given. The sum always stays the same.
 */
export function settle(bills: readonly OpenBill[], received: readonly Money[]): Money[] {
  const money = received.map((row) => ({ ...row }));
  const paidOn = (billId: string) => total(money.filter((row) => row.billId === billId));

  /** Moves up to `amount` of one row, splitting it when a part stays behind. */
  const move = (row: Money, amount: number, billId: string | null): number => {
    const moved = Math.min(amount, row.amount - row.refunded);
    if (moved === row.amount) {
      row.billId = billId;
    } else if (moved > 0) {
      row.amount -= moved;
      money.push({ id: uuidv7(), billId, amount: moved, refunded: 0, splitFrom: row.splitFrom ?? row.id });
    }
    return moved;
  };

  const needed = new Map(bills.map((bill) => [bill.id, bill.total]));
  for (const billId of new Set(money.flatMap((row) => row.billId ?? []))) {
    let excess = paidOn(billId) - (needed.get(billId) ?? 0);
    for (const row of money.filter((one) => one.billId === billId).reverse()) {
      if (excess > 0) excess -= move(row, excess, null);
    }
  }
  for (const bill of bills) {
    let due = bill.total - paidOn(bill.id);
    for (const row of money.filter((one) => one.billId === null)) {
      if (due > 0) due -= move(row, due, bill.id);
    }
  }
  return money;
}

function total(rows: readonly Money[]): number {
  return rows.reduce((sum, row) => sum + row.amount, 0);
}
