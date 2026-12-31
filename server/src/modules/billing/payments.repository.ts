// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import { type PaymentMode, uuidv7 } from '@clinic/shared';
import { ZONE } from '../../db/clinic-time.ts';
import type { Queryable } from '../../db/pool.ts';
import type { PatientReceipt, Receipt } from './billing.schemas.ts';
import type { Money, OpenBill } from './settle.ts';

/** One receipt may be several rows, one for each bill it paid. */
const RECEIPT = `p.receipt_id AS id, p.kind, sum(p.amount) AS amount, p.mode,
  p.received_at AS at, coalesce(u.name, 'Patient') AS "byName",
  coalesce(array_agg(DISTINCT i.number) FILTER (WHERE i.id IS NOT NULL), '{}') AS bills,
  p.note, p.void_reason AS "cancelReason"`;
const JOINS = 'payments p JOIN users u ON u.id = p.received_by LEFT JOIN invoices i ON i.id = p.invoice_id';
const PER_RECEIPT = 'p.receipt_id, p.kind, p.mode, p.received_at, u.name, p.note, p.void_reason';

export async function listReceipts(db: Queryable, patientId: string): Promise<Receipt[]> {
  const { rows } = await db.query<Receipt>(
    `SELECT ${RECEIPT} FROM ${JOINS} WHERE p.patient_id = $1 GROUP BY ${PER_RECEIPT} ORDER BY p.received_at DESC`,
    [patientId],
  );
  return rows;
}

export async function listReceiptsOfDay(db: Queryable, date: string): Promise<PatientReceipt[]> {
  const { rows } = await db.query<PatientReceipt>(
    `SELECT ${RECEIPT}, t.id AS "patientId", t.full_name AS "patientName"
     FROM ${JOINS} JOIN patients t ON t.id = p.patient_id
     WHERE p.received_at >= $1::date::timestamp AT TIME ZONE ${ZONE}
       AND p.received_at < ($1::date + 1)::timestamp AT TIME ZONE ${ZONE}
     GROUP BY ${PER_RECEIPT}, t.id ORDER BY p.received_at DESC`,
    [date],
  );
  return rows;
}

/** Bills still open, the oldest first, which is the order they are paid in. */
export async function listOpenBills(tx: Queryable, patientId: string): Promise<OpenBill[]> {
  const { rows } = await tx.query<OpenBill>(
    "SELECT id, total FROM invoices WHERE patient_id = $1 AND status = 'open' ORDER BY created_at, number",
    [patientId],
  );
  return rows;
}

/** All money kept for a patient, the oldest first. */
export async function listMoney(db: Queryable, patientId: string): Promise<Money[]> {
  const { rows } = await db.query<Money>(
    `SELECT p.id, p.invoice_id AS "billId", p.amount,
            coalesce((SELECT sum(r.amount) FROM payments r WHERE r.refund_of = p.id AND r.voided_at IS NULL), 0) AS refunded
     FROM payments p WHERE p.patient_id = $1 AND p.kind = 'payment' AND p.voided_at IS NULL
     ORDER BY p.received_at, p.id`,
    [patientId],
  );
  return rows;
}

export interface OnlineAdvance {
  /** The row in payments. */
  id: string;
  /** Also the id of the online payment. */
  receiptId: string;
  /** What can still go back. */
  left: number;
}

/** Advances that were paid online, the oldest first. */
export async function listOnlineAdvance(db: Queryable, patientId: string): Promise<OnlineAdvance[]> {
  const { rows } = await db.query<OnlineAdvance>(
    `SELECT * FROM (
       SELECT p.id, p.receipt_id AS "receiptId", p.received_at,
              p.amount - coalesce((SELECT sum(r.amount) FROM payments r WHERE r.refund_of = p.id AND r.voided_at IS NULL), 0) AS left
       FROM payments p
       WHERE p.patient_id = $1 AND p.kind = 'payment' AND p.mode = 'online' AND p.invoice_id IS NULL AND p.voided_at IS NULL
     ) advance WHERE advance.left > 0 ORDER BY received_at, id`,
    [patientId],
  );
  return rows.map(({ id, receiptId, left }) => ({ id, receiptId, left }));
}

export interface NewPayment {
  receiptId: string;
  patientId: string;
  amount: number;
  mode: PaymentMode;
  receivedBy: string;
}

export async function insertPayment(tx: Queryable, payment: NewPayment & { at: Date }): Promise<void> {
  await tx.query(
    `INSERT INTO payments (id, receipt_id, patient_id, kind, amount, mode, received_at, received_by)
     VALUES ($1, $2, $3, 'payment', $4, $5, $7, $6)`,
    [uuidv7(), payment.receiptId, payment.patientId, payment.amount, payment.mode, payment.receivedBy, payment.at],
  );
}

export async function insertRefund(tx: Queryable, refund: NewPayment & { refundOf: string; note: string }): Promise<void> {
  await tx.query(
    `INSERT INTO payments (id, receipt_id, patient_id, kind, amount, mode, received_at, received_by, refund_of, note)
     VALUES ($1, $2, $3, 'refund', $4, $5, now(), $6, $7, $8)`,
    [uuidv7(), refund.receiptId, refund.patientId, refund.amount, refund.mode, refund.receivedBy, refund.refundOf, refund.note],
  );
}

/** Saves a row whose bill or amount changed. */
export async function moveMoney(tx: Queryable, { id, billId, amount }: Money): Promise<void> {
  await tx.query('UPDATE payments SET invoice_id = $2, amount = $3 WHERE id = $1', [id, billId, amount]);
}

/** Saves a part split off another row. It stays on the same receipt, day and person. */
export async function splitMoney(tx: Queryable, { id, billId, amount, splitFrom }: Money): Promise<void> {
  await tx.query(
    `INSERT INTO payments (id, receipt_id, patient_id, kind, amount, mode, received_at, received_by, invoice_id)
     SELECT $1, receipt_id, patient_id, kind, $2, mode, received_at, received_by, $3 FROM payments WHERE id = $4`,
    [id, amount, billId, splitFrom],
  );
}

export interface ReceiptState {
  patientId: string;
  kind: 'payment' | 'refund';
  amount: number;
  mode: PaymentMode;
  cancelled: boolean;
  /** Who received the money or gave it back. */
  byId: string;
  /** How much of it was given back to the patient since. */
  refunded: number;
}

export async function lockReceipt(tx: Queryable, id: string): Promise<ReceiptState | null> {
  await tx.query('SELECT 1 FROM payments WHERE receipt_id = $1 FOR UPDATE', [id]);
  const { rows } = await tx.query<ReceiptState>(
    `SELECT p.patient_id AS "patientId", p.kind, sum(p.amount) AS amount, p.mode, p.voided_at IS NOT NULL AS cancelled, p.received_by AS "byId",
            coalesce(sum((SELECT sum(r.amount) FROM payments r WHERE r.refund_of = p.id AND r.voided_at IS NULL)), 0) AS refunded
     FROM payments p WHERE p.receipt_id = $1 GROUP BY p.patient_id, p.kind, p.mode, p.voided_at, p.received_by`,
    [id],
  );
  return rows[0] ?? null;
}

export async function cancelReceipt(
  tx: Queryable,
  id: string,
  { userId, reason }: { userId: string; reason: string },
): Promise<void> {
  await tx.query(
    'UPDATE payments SET voided_at = now(), voided_by = $2, void_reason = $3 WHERE receipt_id = $1',
    [id, userId, reason],
  );
}
