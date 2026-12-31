// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import type { Queryable } from '../../db/pool.ts';

export interface OnlinePayment {
  id: string;
  patientId: string;
  userId: string;
  amount: number;
  status: 'creating' | 'open' | 'paid' | 'closed';
  linkId: string | null;
  url: string | null;
  expiresAt: Date;
  createdAt: Date;
}

const SELECT = `SELECT id, patient_id AS "patientId", user_id AS "userId", amount, status, link_id AS "linkId", url,
    expires_at AS "expiresAt", created_at AS "createdAt" FROM online_payments`;

export async function findPayment(db: Queryable, id: string): Promise<OnlinePayment | null> {
  const { rows } = await db.query<OnlinePayment>(`${SELECT} WHERE id = $1`, [id]);
  return rows[0] ?? null;
}

export async function lockPayment(tx: Queryable, id: string): Promise<OnlinePayment | null> {
  const { rows } = await tx.query<OnlinePayment>(`${SELECT} WHERE id = $1 FOR UPDATE`, [id]);
  return rows[0] ?? null;
}

/** The one payment page a patient may have open. */
export async function findUnfinished(tx: Queryable, patientId: string): Promise<OnlinePayment | null> {
  const { rows } = await tx.query<OnlinePayment>(`${SELECT} WHERE patient_id = $1 AND status IN ('creating', 'open')`, [
    patientId,
  ]);
  return rows[0] ?? null;
}

export async function insertPayment(
  tx: Queryable,
  payment: Pick<OnlinePayment, 'id' | 'patientId' | 'userId' | 'amount' | 'expiresAt'>,
): Promise<void> {
  await tx.query('INSERT INTO online_payments (id, patient_id, user_id, amount, expires_at) VALUES ($1, $2, $3, $4, $5)', [
    payment.id,
    payment.patientId,
    payment.userId,
    payment.amount,
    payment.expiresAt,
  ]);
}

export async function openPayment(db: Queryable, id: string, { linkId, url }: { linkId: string; url: string }): Promise<void> {
  await db.query(
    `UPDATE online_payments SET status = 'open', link_id = $2, url = $3, next_check_at = now() + interval '1 minute',
            updated_at = now() WHERE id = $1`,
    [id, linkId, url],
  );
}

export async function markPaid(tx: Queryable, id: string, gatewayPaymentId: string): Promise<void> {
  await tx.query(
    `UPDATE online_payments SET status = 'paid', gateway_payment_id = $2, next_check_at = NULL, updated_at = now()
     WHERE id = $1`,
    [id, gatewayPaymentId],
  );
}

/** Banks sometimes answer late, so a closed page is still looked at every hour for a day. */
export async function closePayment(db: Queryable, id: string): Promise<void> {
  await db.query(
    `UPDATE online_payments SET status = 'closed', updated_at = now(),
            next_check_at = CASE WHEN link_id IS NOT NULL AND created_at > now() - interval '1 day'
                                 THEN now() + interval '1 hour' END
     WHERE id = $1 AND status <> 'paid'`,
    [id],
  );
}

/** Payments to ask the gateway about now. Each is put off a minute, so a failing one cannot hold up the rest. */
export async function takeDue(db: Queryable): Promise<string[]> {
  const { rows } = await db.query<{ id: string }>(
    `UPDATE online_payments SET next_check_at = now() + interval '1 minute'
     WHERE id IN (SELECT id FROM online_payments WHERE next_check_at <= now() ORDER BY next_check_at LIMIT 20)
     RETURNING id`,
  );
  return rows.map(({ id }) => id);
}

// Refunds ----------------------------------------------------------------------

export interface OnlineRefund {
  id: string;
  amount: number;
  gatewayRefundId: string | null;
  gatewayPaymentId: string;
  /** Whether it was sent before, with or without an answer. */
  isRetry: boolean;
}

export async function queueRefund(
  tx: Queryable,
  { id, onlinePaymentId, amount }: { id: string; onlinePaymentId: string; amount: number },
): Promise<void> {
  await tx.query('INSERT INTO online_refunds (id, online_payment_id, amount) VALUES ($1, $2, $3)', [id, onlinePaymentId, amount]);
}

/** Refunds to send or to ask about now, put off like payments. Asking twice is safe, as each has a key. */
export async function takeDueRefunds(db: Queryable): Promise<OnlineRefund[]> {
  const { rows } = await db.query<OnlineRefund>(
    `UPDATE online_refunds r SET next_try_at = now() + interval '10 minutes'
     FROM online_payments p
     WHERE p.id = r.online_payment_id
       AND r.id IN (SELECT id FROM online_refunds WHERE status IN ('queued', 'pending') AND next_try_at <= now()
                    ORDER BY next_try_at LIMIT 20)
     RETURNING r.id, r.amount, r.gateway_refund_id AS "gatewayRefundId", p.gateway_payment_id AS "gatewayPaymentId",
               r.tried_at IS NOT NULL AS "isRetry"`,
  );
  return rows;
}

/** Saved before the refund is sent, so that even a crash in between leaves a trace. */
export async function markTried(db: Queryable, id: string): Promise<void> {
  await db.query('UPDATE online_refunds SET tried_at = now() WHERE id = $1', [id]);
}

export async function saveRefund(
  db: Queryable,
  id: string,
  { status, gatewayRefundId = null, error = null }: { status: 'pending' | 'done' | 'failed'; gatewayRefundId?: string | null; error?: string | null },
): Promise<void> {
  await db.query(
    `UPDATE online_refunds SET status = $2, gateway_refund_id = coalesce($3, gateway_refund_id), error = $4, updated_at = now()
     WHERE id = $1`,
    [id, status, gatewayRefundId, error],
  );
}
