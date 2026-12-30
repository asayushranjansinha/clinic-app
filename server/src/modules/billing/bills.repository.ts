// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import { type ChartKind, describeSites } from '@clinic/shared';
import type { Queryable } from '../../db/pool.ts';
import type { Bill, BillLine, UnbilledTreatment } from './billing.schemas.ts';

const SELECT = `SELECT i.id, i.version, i.number, i.patient_id AS "patientId", i.issued_on AS "issuedOn", i.lines, i.discount,
    i.total, i.status = 'void' AS cancelled, i.void_reason AS "cancelReason",
    coalesce((SELECT sum(p.amount) FROM payments p WHERE p.invoice_id = i.id AND p.voided_at IS NULL), 0) AS paid
  FROM invoices i`;

/** The newest first. */
export async function listBills(db: Queryable, patientId: string): Promise<Bill[]> {
  const { rows } = await db.query<Bill>(`${SELECT} WHERE i.patient_id = $1 ORDER BY i.created_at DESC`, [patientId]);
  return rows;
}

export async function lockBill(tx: Queryable, id: string): Promise<Bill | null> {
  await tx.query('SELECT 1 FROM invoices WHERE id = $1 FOR UPDATE', [id]);
  const { rows } = await tx.query<Bill>(`${SELECT} WHERE i.id = $1`, [id]);
  return rows[0] ?? null;
}

/**
 * The next bill number of a financial year, such as INV-2627-0042. Bills are never
 * deleted and changes run one at a time, so counting leaves no gaps and no repeats.
 */
export async function nextNumber(tx: Queryable, year: string): Promise<string> {
  const { rows } = await tx.query<{ series: string; used: number }>(
    `SELECT s.series, (SELECT count(*) FROM invoices WHERE starts_with(number, s.series)) AS used
     FROM (SELECT invoice_prefix || '-' || $1::text || '-' AS series FROM clinic_settings) s`,
    [year],
  );
  const { series, used } = rows[0]!;
  return `${series}${String(used + 1).padStart(4, '0')}`;
}

export interface NewBill {
  id: string;
  number: string;
  patientId: string;
  lines: BillLine[];
  discount: number;
  total: number;
  issuedOn: string;
  createdBy: string;
}

export async function insertBill(tx: Queryable, bill: NewBill): Promise<void> {
  await tx.query(
    `INSERT INTO invoices (id, number, patient_id, lines, discount, total, issued_on, created_by)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
    [
      bill.id,
      bill.number,
      bill.patientId,
      JSON.stringify(bill.lines),
      bill.discount,
      bill.total,
      bill.issuedOn,
      bill.createdBy,
    ],
  );
}

export async function setDiscount(tx: Queryable, id: string, { discount, total }: { discount: number; total: number }): Promise<void> {
  await tx.query(
    'UPDATE invoices SET discount = $2, total = $3, version = version + 1, updated_at = now() WHERE id = $1',
    [id, discount, total],
  );
}

export async function cancelBill(tx: Queryable, id: string, reason: string): Promise<void> {
  await tx.query(
    "UPDATE invoices SET status = 'void', void_reason = $2, version = version + 1, updated_at = now() WHERE id = $1",
    [id, reason],
  );
}

/** Treatments the patient agreed to that are on no open bill. */
export async function listUnbilled(db: Queryable, patientId: string): Promise<UnbilledTreatment[]> {
  const { rows } = await db.query<{ id: string; title: string; price: number; chartKind: ChartKind; sites: string[] }>(
    `SELECT t.id, t.title, t.price, t.chart_kind AS "chartKind", t.sites FROM treatments t
     WHERE t.patient_id = $1 AND t.accepted_at IS NOT NULL
       AND NOT EXISTS (SELECT 1 FROM invoices i WHERE i.patient_id = t.patient_id AND i.status = 'open'
                         AND i.lines @> jsonb_build_array(jsonb_build_object('treatmentId', t.id)))
     ORDER BY t.created_at`,
    [patientId],
  );
  return rows.map(({ id, title, price, chartKind, sites }) => ({
    id,
    title: sites.length ? `${title}, ${describeSites(chartKind, sites)}` : title,
    price,
  }));
}
