// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import type { Medicine, Prescription } from '@clinic/shared';
import { ZONE } from '../../db/clinic-time.ts';
import type { Queryable } from '../../db/pool.ts';
import type { PrescriptionTemplate } from './clinical.schemas.ts';

/** Only the ones that nothing replaced. */
const CURRENT = `SELECT p.id, p.visit_id AS "visitId", (p.issued_at AT TIME ZONE ${ZONE})::date AS "issuedOn", p.items, p.advice,
    json_build_object('id', d.id, 'name', d.name, 'specialty', d.specialty, 'registrationNo', d.registration_no) AS doctor
  FROM prescriptions p JOIN visits v ON v.id = p.visit_id JOIN users d ON d.id = p.doctor_id
  WHERE NOT EXISTS (SELECT 1 FROM prescriptions newer WHERE newer.replaces_id = p.id)`;

/** The latest first. */
export async function listPrescriptions(db: Queryable, patientId: string): Promise<Prescription[]> {
  const { rows } = await db.query<Prescription>(`${CURRENT} AND v.patient_id = $1 ORDER BY p.issued_at DESC`, [patientId]);
  return rows;
}

export async function findCurrent(db: Queryable, visitId: string): Promise<Prescription | null> {
  const { rows } = await db.query<Prescription>(`${CURRENT} AND p.visit_id = $1`, [visitId]);
  return rows[0] ?? null;
}

export async function insertPrescription(
  tx: Queryable,
  one: { id: string; visitId: string; doctorId: string; items: Medicine[]; advice: string | null; replacesId: string | null; at: Date },
): Promise<void> {
  await tx.query(
    `INSERT INTO prescriptions (id, visit_id, doctor_id, items, advice, replaces_id, issued_at)
     VALUES ($1, $2, $3, $4, $5, $6, $7)`,
    [one.id, one.visitId, one.doctorId, JSON.stringify(one.items), one.advice, one.replacesId, one.at],
  );
}

const USUAL_LIMIT = 200;

/** What a doctor prescribed in the last year, as they wrote it last, the most used first. */
export async function listUsualMedicines(db: Queryable, doctorId: string): Promise<Medicine[]> {
  const { rows } = await db.query<{ item: Medicine }>(
    `SELECT (array_agg(item ORDER BY p.issued_at DESC))[1] AS item
     FROM prescriptions p CROSS JOIN jsonb_array_elements(p.items) AS item
     WHERE p.doctor_id = $1 AND p.issued_at > now() - interval '1 year'
     GROUP BY lower(item->>'name') ORDER BY count(*) DESC, max(p.issued_at) DESC LIMIT $2`,
    [doctorId, USUAL_LIMIT],
  );
  return rows.map(({ item }) => item);
}

export async function listTemplates(db: Queryable, doctorId: string): Promise<PrescriptionTemplate[]> {
  const { rows } = await db.query<PrescriptionTemplate>(
    'SELECT id, name, items FROM prescription_templates WHERE doctor_id = $1 AND active ORDER BY name',
    [doctorId],
  );
  return rows;
}

export async function insertTemplate(
  tx: Queryable,
  { id, doctorId, name, items }: { id: string; doctorId: string; name: string; items: Medicine[] },
): Promise<void> {
  await tx.query('INSERT INTO prescription_templates (id, doctor_id, name, items) VALUES ($1, $2, $3, $4)', [
    id,
    doctorId,
    name,
    JSON.stringify(items),
  ]);
}

/** Returns the name of the removed set, or null when this doctor has no such set. */
export async function removeTemplate(tx: Queryable, id: string, doctorId: string): Promise<string | null> {
  const { rows } = await tx.query<{ name: string }>(
    `UPDATE prescription_templates SET active = false, version = version + 1, updated_at = now()
     WHERE id = $1 AND doctor_id = $2 AND active RETURNING name`,
    [id, doctorId],
  );
  return rows[0]?.name ?? null;
}
