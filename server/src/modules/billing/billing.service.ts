// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import type { PaymentMode } from '@clinic/shared';
import { AppError } from '../../common/errors.ts';
import { clinicNow } from '../../db/clinic-time.ts';
import type { Pool, Queryable } from '../../db/pool.ts';
import { findPatient } from '../patients/patients.repository.ts';
import type { Account, Bill, CashDay, Collections, PatientReceipt } from './billing.schemas.ts';
import { listBills, listUnbilled } from './bills.repository.ts';
import * as cash from './cash.repository.ts';
import * as payments from './payments.repository.ts';
import { type Money, settle } from './settle.ts';

/** Everything about one patient's money. */
export async function getAccount(db: Pool, patientId: string): Promise<Account> {
  if (!(await findPatient(db, patientId))) throw new AppError('not_found', 'We could not find that patient.');
  const [{ today }, bills, receipts, unbilled, money, online] = await Promise.all([
    clinicNow(db),
    listBills(db, patientId),
    payments.listReceipts(db, patientId),
    listUnbilled(db, patientId),
    payments.listMoney(db, patientId),
    payments.listOnlineAdvance(db, patientId),
  ]);
  const onlineAdvance = online.reduce((sum, { left }) => sum + left, 0);
  return { today, due: dueOf(bills), advance: advanceOf(money), onlineAdvance, bills, receipts, unbilled };
}

/** What is left to pay on all of these bills. */
export function dueOf(bills: readonly Bill[]): number {
  return bills.filter((bill) => !bill.cancelled).reduce((sum, bill) => sum + bill.total - bill.paid, 0);
}

export async function getCashDay(db: Pool, date: string | undefined): Promise<CashDay> {
  const { today } = await clinicNow(db);
  const day = date ?? today;
  const [movement, closed, uncounted] = await Promise.all([
    cash.sumCash(db, day),
    cash.findClose(db, day),
    cash.listUncounted(db, today),
  ]);
  return { today, date: day, ...movement, closed, uncounted };
}

/** What came in on a day, for the owner. */
export async function getCollections(db: Pool, date: string | undefined): Promise<Collections> {
  const { today } = await clinicNow(db);
  const day = date ?? today;
  const [receipts, billed, totalDue, closed] = await Promise.all([
    payments.listReceiptsOfDay(db, day),
    cash.sumBilled(db, day),
    cash.sumDue(db),
    cash.findClose(db, day),
  ]);
  const valid = receipts.filter((receipt) => receipt.cancelReason === null);
  const paidIn = valid.filter(({ kind }) => kind === 'payment');
  const byStaff = new Map<string, number>();
  const atDesk = paidIn.filter(({ mode }) => mode !== 'online');
  for (const { byName, amount } of atDesk) byStaff.set(byName, (byStaff.get(byName) ?? 0) + amount);
  return {
    today,
    date: day,
    received: sumByMode(paidIn),
    givenBack: sumByMode(valid.filter(({ kind }) => kind === 'refund')),
    billed,
    totalDue,
    byStaff: [...byStaff].map(([name, amount]) => ({ name, amount })).sort((a, b) => b.amount - a.amount),
    receipts,
    closed,
  };
}

function sumByMode(receipts: PatientReceipt[]): Record<PaymentMode, number> {
  const of = (mode: PaymentMode) =>
    receipts.filter((receipt) => receipt.mode === mode).reduce((sum, { amount }) => sum + amount, 0);
  return { cash: of('cash'), upi: of('upi'), card: of('card'), online: of('online') };
}

/** Money received that pays no bill and was not given back. */
export function advanceOf(money: readonly Money[]): number {
  return money.filter(({ billId }) => billId === null).reduce((sum, row) => sum + row.amount - row.refunded, 0);
}

/** Puts a patient's money on their bills again. Every change to bills or payments ends with this. */
export async function settlePatient(tx: Queryable, patientId: string, firstBillId: string | null = null): Promise<void> {
  const [bills, before] = [await payments.listOpenBills(tx, patientId), await payments.listMoney(tx, patientId)];
  const isFirst = (bill: { id: string }) => bill.id === firstBillId;
  const inOrder = [...bills.filter(isFirst), ...bills.filter((bill) => !isFirst(bill))];
  const known = new Map(before.map((row) => [row.id, row]));
  for (const row of settle(inOrder, before)) {
    const old = known.get(row.id);
    if (!old) await payments.splitMoney(tx, row);
    else if (old.billId !== row.billId || old.amount !== row.amount) await payments.moveMoney(tx, row);
  }
}
