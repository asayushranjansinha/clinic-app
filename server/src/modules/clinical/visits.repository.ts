// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import { findReadingPart, type Reading, uuidv7 } from '@clinic/shared';
import { ZONE } from '../../db/clinic-time.ts';
import type { Queryable } from '../../db/pool.ts';
import type { SaveVisitInput, Visit } from './clinical.schemas.ts';

const SELECT = `SELECT v.id, v.version, v.patient_id AS "patientId", v.appointment_id AS "appointmentId",
    json_build_object('id', d.id, 'name', d.name) AS doctor, (v.started_at AT TIME ZONE ${ZONE})::date AS date,
    v.finished_at IS NOT NULL AS finished, coalesce(f.fields, '[]') AS fields, v.form_answers AS answers, v.notes,
    v.patient_summary AS "patientSummary", v.return_by AS "returnBy", v.shared_at IS NOT NULL AS shared,
    coalesce((SELECT json_agg(json_build_object('type', r.reading_type, 'value', r.reading_value))
              FROM health_readings r WHERE r.visit_id = v.id), '[]') AS readings,
    coalesce((SELECT json_agg(json_build_object('treatmentId', t.id, 'title', t.title,
                                                'sessionNo', w.session_no, 'workDone', w.work_done) ORDER BY t.created_at)
              FROM visit_treatments w JOIN treatments t ON t.id = w.treatment_id WHERE w.visit_id = v.id), '[]') AS work
  FROM visits v JOIN users d ON d.id = v.doctor_id LEFT JOIN form_templates f ON f.id = v.form_template_id`;

/** The latest first. */
export async function listVisits(db: Queryable, patientId: string, limit: number): Promise<Visit[]> {
  const { rows } = await db.query<Visit>(`${SELECT} WHERE v.patient_id = $1 ORDER BY v.started_at DESC LIMIT $2`, [
    patientId,
    limit,
  ]);
  return rows;
}

export async function lockVisit(tx: Queryable, id: string): Promise<Visit | null> {
  await tx.query('SELECT 1 FROM visits WHERE id = $1 FOR UPDATE', [id]);
  const { rows } = await tx.query<Visit>(`${SELECT} WHERE v.id = $1`, [id]);
  return rows[0] ?? null;
}

export async function findVisitPatient(db: Queryable, visitId: string): Promise<string | null> {
  const { rows } = await db.query<{ patientId: string }>('SELECT patient_id AS "patientId" FROM visits WHERE id = $1', [
    visitId,
  ]);
  return rows[0]?.patientId ?? null;
}

export async function findReturnDay(db: Queryable, visitId: string): Promise<string | null> {
  const { rows } = await db.query<{ returnBy: string | null }>('SELECT return_by AS "returnBy" FROM visits WHERE id = $1', [
    visitId,
  ]);
  return rows[0]?.returnBy ?? null;
}

export async function setShared(tx: Queryable, id: string, shared: boolean): Promise<void> {
  await tx.query('UPDATE visits SET shared_at = CASE WHEN $2 THEN now() END WHERE id = $1', [id, shared]);
}

export async function insertVisit(
  tx: Queryable,
  visit: { id: string; patientId: string; doctorId: string; appointmentId: string | null; formId: string | null; at: Date },
): Promise<void> {
  await tx.query(
    `INSERT INTO visits (id, patient_id, doctor_id, appointment_id, form_template_id, started_at, version)
     VALUES ($1, $2, $3, $4, $5, $6, 0)`,
    [visit.id, visit.patientId, visit.doctorId, visit.appointmentId, visit.formId, visit.at],
  );
}

/** Replaces everything the doctor can write. A finished visit stays finished. */
export async function writeVisit(tx: Queryable, input: SaveVisitInput, at: Date): Promise<Visit> {
  await tx.query(
    `UPDATE visits SET form_answers = $2, notes = $3, patient_summary = $4, return_by = $5,
            finished_at = CASE WHEN $6 THEN coalesce(finished_at, $7) ELSE finished_at END,
            version = version + 1, updated_at = now()
     WHERE id = $1`,
    [input.id, JSON.stringify(input.answers), input.notes, input.patientSummary, input.returnBy, input.finish, at],
  );
  await replaceReadings(tx, input.id, input.readings);
  await replaceWork(tx, input.id, input.work);
  return (await lockVisit(tx, input.id))!;
}

async function replaceReadings(tx: Queryable, visitId: string, readings: Reading[]): Promise<void> {
  await tx.query('DELETE FROM health_readings WHERE visit_id = $1', [visitId]);
  for (const { type, value } of readings) {
    await tx.query(
      `INSERT INTO health_readings (id, patient_id, visit_id, reading_type, reading_value, unit, recorded_at)
       SELECT $1, patient_id, id, $3, $4, $5, started_at FROM visits WHERE id = $2`,
      [uuidv7(), visitId, type, value, findReadingPart(type)!.unit],
    );
  }
}

/** A session keeps the number it was given, however often the visit is corrected. */
async function replaceWork(tx: Queryable, visitId: string, work: SaveVisitInput['work']): Promise<void> {
  await tx.query('DELETE FROM visit_treatments WHERE visit_id = $1 AND treatment_id <> ALL($2)', [
    visitId,
    work.map(({ treatmentId }) => treatmentId),
  ]);
  for (const { treatmentId, workDone } of work) {
    await tx.query(
      `INSERT INTO visit_treatments (id, visit_id, treatment_id, session_no, work_done)
       SELECT $1, $2, $3, coalesce(max(session_no), 0) + 1, $4 FROM visit_treatments WHERE treatment_id = $3
       ON CONFLICT (visit_id, treatment_id) DO UPDATE SET work_done = excluded.work_done`,
      [uuidv7(), visitId, treatmentId, workDone],
    );
  }
}
