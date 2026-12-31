// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import { DESK_MODES, PAYMENT_MODES, type PaymentMode } from '@clinic/shared';
import { z } from 'zod';

const MAX_PAISE = 100_000_000;
const amount = z.int().min(1).max(MAX_PAISE);
const mode = z.enum(Object.keys(PAYMENT_MODES) as [PaymentMode, ...PaymentMode[]]);
const reason = z.string().trim().min(1, 'Please give a reason.').max(300);
const day = z.iso.date();

/** The server looks up every title and price, so a phone can never invent one. */
const newLine = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('service'), serviceId: z.uuid(), quantity: z.int().min(1).max(99) }),
  z.object({ kind: z.literal('treatment'), treatmentId: z.uuid() }),
]);

export const addBillInput = z.object({
  id: z.uuid(),
  patientId: z.uuid(),
  lines: z.array(newLine).min(1, 'Add something to the bill.').max(30),
  /** In paise. Only the owner may give one. */
  discount: z.int().min(0).max(MAX_PAISE),
  /** What the person saw before saving. Refused when prices changed meanwhile. */
  expectedTotal: z.int().min(0),
});
export const changeDiscountInput = z.object({ id: z.uuid(), version: z.int(), discount: z.int().min(0).max(MAX_PAISE) });
export const cancelBillInput = z.object({ id: z.uuid(), version: z.int(), reason });
export const takePaymentInput = z.object({
  id: z.uuid(),
  patientId: z.uuid(),
  amount,
  /** Online money is only ever recorded by the server itself. */
  mode: z.enum(DESK_MODES),
  /** The bill to pay first. The rest goes to the oldest bills, then becomes an advance. */
  billId: z.uuid().nullable(),
});
export const giveBackInput = z.object({ id: z.uuid(), patientId: z.uuid(), amount, mode, reason });
export const cancelReceiptInput = z.object({ id: z.uuid(), reason });
export const closeCashInput = z.object({
  day,
  /** What the person was told should be there. */
  expected: z.int(),
  counted: z.int().min(0).max(MAX_PAISE),
  note: z.string().trim().max(300).nullable(),
});

export const patientParams = z.object({ id: z.uuid() });
export const dayQuery = z.object({ date: day.optional() });

const billLine = z.object({
  title: z.string(),
  quantity: z.number(),
  amount: z.number(),
  serviceId: z.string().nullable(),
  treatmentId: z.string().nullable(),
});
export const billSchema = z.object({
  id: z.string(),
  version: z.number(),
  number: z.string(),
  patientId: z.string(),
  issuedOn: day,
  lines: z.array(billLine),
  discount: z.number(),
  /** After the discount. */
  total: z.number(),
  paid: z.number(),
  cancelled: z.boolean(),
  cancelReason: z.string().nullable(),
});
export const receiptSchema = z.object({
  id: z.string(),
  kind: z.enum(['payment', 'refund']),
  amount: z.number(),
  mode,
  at: z.date(),
  byName: z.string(),
  /** Numbers of the bills it paid. */
  bills: z.array(z.string()),
  note: z.string().nullable(),
  cancelReason: z.string().nullable(),
});
const unbilledSchema = z.object({ id: z.string(), title: z.string(), price: z.number() });

export const accountReply = z.object({
  today: day,
  due: z.number(),
  advance: z.number(),
  /** The part of the advance that can go back the way it was paid online. */
  onlineAdvance: z.number(),
  bills: z.array(billSchema),
  receipts: z.array(receiptSchema),
  /** Treatments going on or past that no bill covers yet. */
  unbilled: z.array(unbilledSchema),
});

export const cashCloseSchema = z.object({
  expected: z.number(),
  counted: z.number(),
  note: z.string().nullable(),
  byName: z.string(),
  at: z.date(),
});
export const cashReply = z.object({
  today: day,
  date: day,
  received: z.number(),
  givenBack: z.number(),
  closed: cashCloseSchema.nullable(),
  /** Recent earlier days with cash that nobody counted. */
  uncounted: z.array(day),
});

const byMode = z.object({ cash: z.number(), upi: z.number(), card: z.number(), online: z.number() });
const patientReceipt = receiptSchema.extend({ patientId: z.string(), patientName: z.string() });
export const collectionsReply = z.object({
  today: day,
  date: day,
  received: byMode,
  givenBack: byMode,
  /** Total of the bills made that day. */
  billed: z.number(),
  /** What all patients together owe now. */
  totalDue: z.number(),
  byStaff: z.array(z.object({ name: z.string(), amount: z.number() })),
  receipts: z.array(patientReceipt),
  closed: cashCloseSchema.nullable(),
});

export type NewLine = z.output<typeof newLine>;
export type BillLine = z.infer<typeof billLine>;
export type Bill = z.infer<typeof billSchema>;
export type Receipt = z.infer<typeof receiptSchema>;
export type PatientReceipt = z.infer<typeof patientReceipt>;
export type UnbilledTreatment = z.infer<typeof unbilledSchema>;
export type Account = z.infer<typeof accountReply>;
export type CashDay = z.infer<typeof cashReply>;
export type CashClose = z.infer<typeof cashCloseSchema>;
export type Collections = z.infer<typeof collectionsReply>;
