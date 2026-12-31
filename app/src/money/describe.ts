// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import { formatMoney, PAYMENT_MODES } from '@clinic/shared';
import type { Account, Bill, Receipt } from '@/api/types';

/** A bill without what only the clinic knows about it. */
export type PlainBill = Omit<Bill, 'patientId' | 'cancelReason'>;

export const dueOn = (bill: PlainBill): number => (bill.cancelled ? 0 : bill.total - bill.paid);

export function billStatus(bill: PlainBill): string {
  if (bill.cancelled) return 'Cancelled';
  if (dueOn(bill) === 0) return 'Paid';
  return bill.paid > 0 ? 'Part paid' : 'Not paid';
}

/** For example "Consultation and 2 more". */
export function describeLines({ lines }: PlainBill): string {
  const [first, ...others] = lines;
  return others.length ? `${first?.title} and ${others.length} more` : (first?.title ?? '');
}

export function describeBalance({ due, advance, incomplete }: Pick<Account, 'due' | 'advance' | 'incomplete'>): string {
  if (incomplete) return 'Balance not on this phone';
  if (due > 0) return `${formatMoney(due)} to pay`;
  return advance > 0 ? `${formatMoney(advance)} paid in advance` : 'Nothing to pay';
}

export function describeReceipt({ kind, mode }: Pick<Receipt, 'kind' | 'mode'>): string {
  if (mode === 'online') return kind === 'payment' ? 'Paid online' : 'Given back online';
  return kind === 'payment' ? `Paid by ${wayOf(mode)}` : `Given back by ${wayOf(mode)}`;
}

const wayOf = (mode: Receipt['mode']) => (mode === 'upi' ? PAYMENT_MODES.upi : PAYMENT_MODES[mode].toLowerCase());

/** Money given back is shown as leaving the clinic. */
export const signedAmount = ({ kind, amount }: Pick<Receipt, 'kind' | 'amount'>): string => `${kind === 'refund' ? '−' : ''}${formatMoney(amount)}`;
