// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import type { ChartKind, TreatmentStatus } from '@clinic/shared';
import { ZONE } from '../../db/clinic-time.ts';
import type { Queryable } from '../../db/pool.ts';
import type { AddTreatmentInput, Treatment } from './clinical.schemas.ts';

const SELECT = `SELECT t.id, t.version, t.patient_id AS "patientId",
    coalesce(s.specialty, d.specialty) AS specialty, t.title, t.chart_kind AS "chartKind", t.sites, t.price,
    t.sessions_planned AS "sessionsPlanned", t.gap_days AS "gapDays", t.status, t.started_on AS "startedOn",
    json_build_object('id', d.id, 'name', d.name) AS doctor,
    (SELECT count(*) FROM visit_treatments w JOIN visits v ON v.id = w.visit_id
     WHERE w.treatment_id = t.id AND v.finished_at IS NOT NULL) AS "sessionsDone"
  FROM treatments t JOIN users d ON d.id = t.doctor_id LEFT JOIN services s ON s.id = t.service_id`;

/** Treatments going on come first, then those waiting for an answer, then past ones. */
export async function listTreatments(db: Queryable, patientId: string): Promise<Treatment[]> {
  const { rows } = await db.query<Treatment>(
    `${SELECT} WHERE t.patient_id = $1
     ORDER BY array_position('{active,proposed,finished,stopped}'::text[], t.status), t.created_at DESC`,
    [patientId],
  );
  return rows;
}

export async function lockTreatment(tx: Queryable, id: string): Promise<Treatment | null> {
  await tx.query('SELECT 1 FROM treatments WHERE id = $1 FOR UPDATE', [id]);
  const { rows } = await tx.query<Treatment>(`${SELECT} WHERE t.id = $1`, [id]);
  return rows[0] ?? null;
}

/** Copies the title and price, so a later change to the price list leaves this plan alone. */
export async function insertTreatment(
  tx: Queryable,
  input: AddTreatmentInput,
  { title, chartKind, doctorId }: { title: string; chartKind: ChartKind; doctorId: string },
): Promise<Treatment> {
  await tx.query(
    `INSERT INTO treatments (id, patient_id, doctor_id, service_id, title, chart_kind, sites, price, sessions_planned,
                             gap_days, created_by)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $3)`,
    [
      input.id,
      input.patientId,
      doctorId,
      input.serviceId,
      title,
      chartKind,
      input.sites,
      input.price,
      input.sessionsPlanned,
      input.gapDays,
    ],
  );
  return input.agreed
    ? setTreatmentStatus(tx, input.id, { status: 'active', userId: doctorId })
    : (await lockTreatment(tx, input.id))!;
}

/** Starting also records who noted that the patient agreed, and when. */
export async function setTreatmentStatus(
  tx: Queryable,
  id: string,
  { status, userId }: { status: TreatmentStatus; userId: string },
): Promise<Treatment> {
  await tx.query(
    `UPDATE treatments SET status = $2,
            accepted_at = CASE WHEN $2 = 'active' THEN coalesce(accepted_at, now()) ELSE accepted_at END,
            accepted_by = CASE WHEN $2 = 'active' THEN coalesce(accepted_by, $3) ELSE accepted_by END,
            started_on = CASE WHEN $2 = 'active' THEN coalesce(started_on, (now() AT TIME ZONE ${ZONE})::date)
                              ELSE started_on END,
            version = version + 1, updated_at = now()
     WHERE id = $1`,
    [id, status, userId],
  );
  return (await lockTreatment(tx, id))!;
}

export async function changePlan(
  tx: Queryable,
  { id, sessionsPlanned, gapDays }: { id: string; sessionsPlanned: number; gapDays: number | null },
): Promise<Treatment> {
  await tx.query(
    'UPDATE treatments SET sessions_planned = $2, gap_days = $3, version = version + 1, updated_at = now() WHERE id = $1',
    [id, sessionsPlanned, gapDays],
  );
  return (await lockTreatment(tx, id))!;
}
