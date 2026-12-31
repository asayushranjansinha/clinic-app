// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import type { Relation } from '@clinic/shared';
import { ZONE } from '../../db/clinic-time.ts';
import type { Queryable } from '../../db/pool.ts';
import type { Access, Requests } from './access.schemas.ts';

export async function findAccess(db: Queryable, patientId: string): Promise<Access | null> {
  const { rows } = await db.query<Access>(
    `SELECT u.phone, p.relation,
            CASE WHEN p.access_confirmed_at IS NOT NULL THEN json_build_object(
              'on', (p.access_confirmed_at AT TIME ZONE ${ZONE})::date, 'byName', c.name) END AS confirmed
     FROM patients p JOIN users u ON u.id = p.user_id LEFT JOIN users c ON c.id = p.access_confirmed_by
     WHERE p.id = $1`,
    [patientId],
  );
  return rows[0] ?? null;
}

export async function listUnconfirmed(db: Queryable, limit: number): Promise<Requests['people']> {
  const { rows } = await db.query<Requests['people'][number]>(
    `SELECT json_build_object('id', p.id, 'fullName', p.full_name, 'birthYear', p.birth_year) AS patient,
            u.phone, p.relation
     FROM patients p JOIN users u ON u.id = p.user_id
     WHERE p.access_confirmed_at IS NULL AND p.archived_at IS NULL ORDER BY p.created_at DESC LIMIT $1`,
    [limit],
  );
  return rows;
}

export async function listRequestedVisits(db: Queryable, limit: number): Promise<Requests['visits']> {
  const { rows } = await db.query<Requests['visits'][number]>(
    `SELECT a.id, a.visit_date AS date, to_char(a.starts_at AT TIME ZONE ${ZONE}, 'HH24:MI') AS "startsAt",
            a.token_no AS "tokenNo", p.full_name AS "patientName", d.name AS "doctorName"
     FROM appointments a JOIN patients p ON p.id = a.patient_id JOIN users d ON d.id = a.doctor_id
     WHERE a.status = 'requested' AND a.ends_at > now() ORDER BY a.starts_at, a.token_no LIMIT $1`,
    [limit],
  );
  return rows;
}

/** How alike two full names must be. It keeps misspellings, and leaves out people who only share a surname. */
const CLOSE_NAME = 0.45;

/** The ids of records without a login that look like this patient: the same number, or a close name. */
export async function findLookalikes(db: Queryable, patientId: string, limit: number): Promise<string[]> {
  const { rows } = await db.query<{ id: string }>(
    `SELECT other.id FROM patients p JOIN users u ON u.id = p.user_id
     JOIN patients other ON other.id <> p.id AND other.user_id IS NULL AND other.archived_at IS NULL
       AND (other.phone = u.phone
            OR (p.full_name % other.full_name AND similarity(p.full_name, other.full_name) >= ${CLOSE_NAME}))
     WHERE p.id = $1
     ORDER BY other.phone IS NOT DISTINCT FROM u.phone DESC, similarity(p.full_name, other.full_name) DESC
     LIMIT $2`,
    [patientId, limit],
  );
  return rows.map(({ id }) => id);
}

export interface Link {
  userId: string | null;
  relation: Relation;
  confirmed: boolean;
  archived: boolean;
}

export async function lockLink(tx: Queryable, patientId: string): Promise<Link | null> {
  const { rows } = await tx.query<Link>(
    `SELECT user_id AS "userId", relation, access_confirmed_at IS NOT NULL AS confirmed,
            archived_at IS NOT NULL AS archived FROM patients WHERE id = $1 FOR UPDATE`,
    [patientId],
  );
  return rows[0] ?? null;
}

export async function confirm(
  tx: Queryable,
  { patientId, userId, relation, by }: { patientId: string; userId: string; relation: Relation; by: string },
): Promise<void> {
  await tx.query(
    `UPDATE patients SET user_id = $2, relation = $3, access_confirmed_by = $4, access_confirmed_at = now(),
            version = version + 1, updated_at = now() WHERE id = $1`,
    [patientId, userId, relation, by],
  );
}

/** The record stays with the clinic. Only the login loses it. */
export async function unlink(tx: Queryable, patientId: string, { archive }: { archive: boolean }): Promise<void> {
  await tx.query(
    `UPDATE patients SET user_id = NULL, relation = 'self', access_confirmed_by = NULL, access_confirmed_at = NULL,
            archived_at = CASE WHEN $2 THEN now() ELSE archived_at END, version = version + 1, updated_at = now()
     WHERE id = $1`,
    [patientId, archive],
  );
}

/** Whether staff wrote anything in a record: notes, plans, a chart or money. */
export async function hasCare(db: Queryable, patientId: string): Promise<boolean> {
  const { rows } = await db.query<{ found: boolean }>(
    `SELECT EXISTS (SELECT 1 FROM visits WHERE patient_id = $1)
         OR EXISTS (SELECT 1 FROM treatments WHERE patient_id = $1)
         OR EXISTS (SELECT 1 FROM chart_conditions WHERE patient_id = $1)
         OR EXISTS (SELECT 1 FROM invoices WHERE patient_id = $1)
         OR EXISTS (SELECT 1 FROM payments WHERE patient_id = $1) AS found`,
    [patientId],
  );
  return rows[0]!.found;
}

/** Whether both have a visit open with the same doctor on the same day, which only one patient cannot have. */
export async function haveSameVisit(db: Queryable, fromId: string, toId: string): Promise<boolean> {
  const { rowCount } = await db.query(
    `SELECT 1 FROM appointments a JOIN appointments b
       ON b.patient_id = $2 AND b.doctor_id = a.doctor_id AND b.visit_date = a.visit_date
     WHERE a.patient_id = $1 AND a.status IN ('requested', 'booked', 'arrived', 'with_doctor')
       AND b.status IN ('requested', 'booked', 'arrived', 'with_doctor') LIMIT 1`,
    [fromId, toId],
  );
  return Boolean(rowCount);
}

/** Moves what a person added in the app to the clinic's own record. Nothing the clinic wrote is replaced. */
export async function moveContents(tx: Queryable, fromId: string, toId: string): Promise<void> {
  await tx.query('UPDATE appointments SET patient_id = $2, version = version + 1, updated_at = now() WHERE patient_id = $1', [
    fromId,
    toId,
  ]);
  await tx.query('UPDATE messages SET patient_id = $2 WHERE patient_id = $1', [fromId, toId]);
  await tx.query('UPDATE files SET patient_id = $2 WHERE patient_id = $1', [fromId, toId]);
  await tx.query(
    `UPDATE patients t SET phone = coalesce(t.phone, f.phone), birth_year = coalesce(t.birth_year, f.birth_year),
            gender = coalesce(t.gender, f.gender), whatsapp_ok = t.whatsapp_ok OR f.whatsapp_ok,
            history_template_id = CASE WHEN t.history_answers IS NULL THEN f.history_template_id ELSE t.history_template_id END,
            history_answers = coalesce(t.history_answers, f.history_answers),
            history_saved_at = CASE WHEN t.history_answers IS NULL THEN f.history_saved_at ELSE t.history_saved_at END,
            history_saved_by = CASE WHEN t.history_answers IS NULL THEN f.history_saved_by ELSE t.history_saved_by END,
            allergies = t.allergies || ARRAY(SELECT a FROM unnest(f.allergies) a
              WHERE lower(a) <> ALL (SELECT lower(b) FROM unnest(t.allergies) b))
     FROM patients f WHERE t.id = $2 AND f.id = $1`,
    [fromId, toId],
  );
}

export async function revokePatientDevices(tx: Queryable, userId: string): Promise<number> {
  const { rowCount } = await tx.query(
    "UPDATE devices SET revoked_at = now(), push_token = NULL WHERE user_id = $1 AND audience = 'patient' AND revoked_at IS NULL",
    [userId],
  );
  return rowCount ?? 0;
}
