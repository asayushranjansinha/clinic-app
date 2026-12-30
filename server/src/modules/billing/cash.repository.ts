// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import { ZONE } from '../../db/clinic-time.ts';
import type { Queryable } from '../../db/pool.ts';
import type { CashClose } from './billing.schemas.ts';

export interface CashMovement {
  received: number;
  givenBack: number;
}

/** Cash that went into and out of the drawer on a day. */
export async function sumCash(db: Queryable, date: string): Promise<CashMovement> {
  const { rows } = await db.query<CashMovement>(
    `SELECT coalesce(sum(amount) FILTER (WHERE kind = 'payment'), 0) AS received,
            coalesce(sum(amount) FILTER (WHERE kind = 'refund'), 0) AS "givenBack"
     FROM payments
     WHERE mode = 'cash' AND voided_at IS NULL
       AND received_at >= $1::date::timestamp AT TIME ZONE ${ZONE}
       AND received_at < ($1::date + 1)::timestamp AT TIME ZONE ${ZONE}`,
    [date],
  );
  return rows[0]!;
}

export async function findClose(db: Queryable, date: string): Promise<CashClose | null> {
  const { rows } = await db.query<CashClose>(
    `SELECT c.expected, c.counted, c.note, u.name AS "byName", c.closed_at AS at
     FROM cash_closes c JOIN users u ON u.id = c.closed_by WHERE c.day = $1`,
    [date],
  );
  return rows[0] ?? null;
}

/** Days of the last week before `today` whose cash was never counted, or changed after the count. */
export async function listUncounted(db: Queryable, today: string): Promise<string[]> {
  const { rows } = await db.query<{ day: string }>(
    `WITH days AS (
       SELECT (received_at AT TIME ZONE ${ZONE})::date AS day,
              greatest(sum(CASE kind WHEN 'payment' THEN amount ELSE -amount END), 0) AS expected
       FROM payments
       WHERE mode = 'cash' AND voided_at IS NULL
         AND received_at >= ($1::date - 7)::timestamp AT TIME ZONE ${ZONE}
         AND received_at < $1::date::timestamp AT TIME ZONE ${ZONE}
       GROUP BY 1
     )
     SELECT days.day FROM days LEFT JOIN cash_closes c ON c.day = days.day
     WHERE c.expected IS DISTINCT FROM days.expected
     ORDER BY days.day DESC`,
    [today],
  );
  return rows.map(({ day }) => day);
}

/** Counting a day again replaces the earlier count, which stays in audit_log. */
export async function saveClose(
  tx: Queryable,
  { day, expected, counted, note, userId }: { day: string; expected: number; counted: number; note: string | null; userId: string },
): Promise<void> {
  await tx.query(
    `INSERT INTO cash_closes (day, expected, counted, note, closed_by) VALUES ($1, $2, $3, $4, $5)
     ON CONFLICT (day) DO UPDATE SET expected = excluded.expected, counted = excluded.counted, note = excluded.note,
       closed_by = excluded.closed_by, closed_at = now()`,
    [day, expected, counted, note, userId],
  );
}

export async function sumBilled(db: Queryable, date: string): Promise<number> {
  const { rows } = await db.query<{ total: number }>(
    "SELECT coalesce(sum(total), 0) AS total FROM invoices WHERE issued_on = $1 AND status = 'open'",
    [date],
  );
  return rows[0]!.total;
}

/** What all patients together still owe. */
export async function sumDue(db: Queryable): Promise<number> {
  const { rows } = await db.query<{ due: number }>(
    `SELECT coalesce((SELECT sum(total) FROM invoices WHERE status = 'open'), 0)
          - coalesce((SELECT sum(p.amount) FROM payments p JOIN invoices i ON i.id = p.invoice_id
                      WHERE i.status = 'open' AND p.voided_at IS NULL), 0) AS due`,
  );
  return rows[0]!.due;
}
