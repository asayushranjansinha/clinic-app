// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import type { AppointmentStatus, TimeSpan } from '@clinic/shared';
import { ZONE } from '../../db/clinic-time.ts';
import type { Queryable } from '../../db/pool.ts';
import type { Appointment } from './appointments.schemas.ts';

const SELECT = `SELECT a.id, a.version, a.status, a.visit_date AS date,
    to_char(a.starts_at AT TIME ZONE ${ZONE}, 'HH24:MI') AS "startsAt",
    to_char(a.ends_at AT TIME ZONE ${ZONE}, 'HH24:MI') AS "endsAt",
    a.token_no AS "tokenNo", a.walk_in AS "walkIn", a.urgent, a.reason,
    to_char(a.arrived_at AT TIME ZONE ${ZONE}, 'HH24:MI') AS "arrivedAt",
    json_build_object('id', d.id, 'name', d.name) AS doctor,
    json_build_object('id', p.id, 'fullName', p.full_name, 'phone', p.phone, 'birthYear', p.birth_year,
                      'gender', p.gender, 'allergies', p.allergies) AS patient
  FROM appointments a JOIN users d ON d.id = a.doctor_id JOIN patients p ON p.id = a.patient_id`;

/** Statuses in which a visit is still going to happen, or is happening. */
const OPEN = `('requested', 'booked', 'arrived', 'with_doctor')`;

export async function listDay(db: Queryable, date: string): Promise<Appointment[]> {
  const { rows } = await db.query<Appointment>(
    `${SELECT} WHERE a.visit_date = $1 ORDER BY a.starts_at, a.token_no, a.created_at`,
    [date],
  );
  return rows;
}

/** A patient's visits, the latest first. */
export async function listForPatient(db: Queryable, patientId: string, limit: number): Promise<Appointment[]> {
  const { rows } = await db.query<Appointment>(
    `${SELECT} WHERE a.patient_id = $1 ORDER BY a.starts_at DESC LIMIT $2`,
    [patientId, limit],
  );
  return rows;
}

export async function findAppointment(db: Queryable, id: string): Promise<Appointment | null> {
  const { rows } = await db.query<Appointment>(`${SELECT} WHERE a.id = $1`, [id]);
  return rows[0] ?? null;
}

export async function lockAppointment(tx: Queryable, id: string): Promise<Appointment | null> {
  await tx.query('SELECT 1 FROM appointments WHERE id = $1 FOR UPDATE', [id]);
  return findAppointment(tx, id);
}

/** The times a doctor has already given out on a day. Walk-ins and tokens queue, so they hold no time. */
export async function listTaken(
  db: Queryable,
  { doctorId, date, except = null }: { doctorId: string; date: string; except?: string | null },
): Promise<TimeSpan[]> {
  const { rows } = await db.query<TimeSpan>(
    `SELECT to_char(starts_at AT TIME ZONE ${ZONE}, 'HH24:MI') AS "from",
            to_char(ends_at AT TIME ZONE ${ZONE}, 'HH24:MI') AS "to"
     FROM appointments
     WHERE doctor_id = $1 AND visit_date = $2 AND id IS DISTINCT FROM $3
       AND status NOT IN ('cancelled', 'no_show') AND NOT walk_in AND token_no IS NULL`,
    [doctorId, date, except],
  );
  return rows;
}

/** How many tokens of a session are in use on a day, and the highest number ever given. */
export async function countTokens(
  db: Queryable,
  hoursId: string,
  date: string,
): Promise<{ used: number; highest: number }> {
  const { rows } = await db.query<{ used: number; highest: number }>(
    `SELECT count(*) FILTER (WHERE status <> 'cancelled') AS used, coalesce(max(token_no), 0) AS highest
     FROM appointments WHERE doctor_hours_id = $1 AND visit_date = $2`,
    [hoursId, date],
  );
  return rows[0]!;
}

export async function hasOpenVisit(
  db: Queryable,
  visit: { patientId: string; doctorId: string; date: string; except: string | null },
): Promise<boolean> {
  const { rowCount } = await db.query(
    `SELECT 1 FROM appointments WHERE patient_id = $1 AND doctor_id = $2 AND visit_date = $3
       AND id IS DISTINCT FROM $4 AND status IN ${OPEN} LIMIT 1`,
    [visit.patientId, visit.doctorId, visit.date, visit.except],
  );
  return Boolean(rowCount);
}

/** Whether a patient is still expected, today or later. */
export async function isExpected(db: Queryable, patientId: string): Promise<boolean> {
  const { rowCount } = await db.query(
    `SELECT 1 FROM appointments WHERE patient_id = $1 AND status IN ${OPEN}
       AND visit_date >= (now() AT TIME ZONE ${ZONE})::date LIMIT 1`,
    [patientId],
  );
  return Boolean(rowCount);
}

/** Gives back the times a patient asked for but was never given. */
export async function cancelRequestsOf(tx: Queryable, patientId: string, at: Date): Promise<void> {
  const { rows } = await tx.query<{ id: string }>("SELECT id FROM appointments WHERE patient_id = $1 AND status = 'requested'", [
    patientId,
  ]);
  for (const { id } of rows) await setStatus(tx, id, 'cancelled', at);
}

/** Where a visit sits in the day. */
export interface Place {
  date: string;
  startsAt: string;
  endsAt: string;
  hoursId: string | null;
  tokenNo: number | null;
}

interface NewAppointment {
  id: string;
  patientId: string;
  doctorId: string;
  place: Place;
  reason: string | null;
  urgent: boolean;
  /** Someone who walks in is already here. A patient the clinic does not know yet only asks. */
  status: 'requested' | 'booked' | 'arrived';
  bookedBy: string;
  at: Date;
}

export async function insertAppointment(tx: Queryable, visit: NewAppointment): Promise<Appointment> {
  const { place } = visit;
  await tx.query(
    `INSERT INTO appointments (id, patient_id, doctor_id, visit_date, starts_at, ends_at, doctor_hours_id, token_no,
                               reason, urgent, walk_in, booked_by, status, arrived_at)
     VALUES ($1, $2, $3, $4, ($4::date + $5::time) AT TIME ZONE ${ZONE}, ($4::date + $6::time) AT TIME ZONE ${ZONE},
             $7, $8, $9, $10, $11 = 'arrived', $12, $11, CASE WHEN $11 = 'arrived' THEN $13::timestamptz END)`,
    [
      visit.id,
      visit.patientId,
      visit.doctorId,
      place.date,
      place.startsAt,
      place.endsAt,
      place.hoursId,
      place.tokenNo,
      visit.reason,
      visit.urgent,
      visit.status,
      visit.bookedBy,
      visit.at,
    ],
  );
  return (await findAppointment(tx, visit.id))!;
}

export async function moveAppointment(
  tx: Queryable,
  id: string,
  { doctorId, place }: { doctorId: string; place: Place },
): Promise<Appointment> {
  await tx.query(
    `UPDATE appointments SET doctor_id = $2, visit_date = $3, starts_at = ($3::date + $4::time) AT TIME ZONE ${ZONE},
            ends_at = ($3::date + $5::time) AT TIME ZONE ${ZONE}, doctor_hours_id = $6, token_no = $7,
            version = version + 1, updated_at = now()
     WHERE id = $1`,
    [id, doctorId, place.date, place.startsAt, place.endsAt, place.hoursId, place.tokenNo],
  );
  return (await findAppointment(tx, id))!;
}

export async function setStatus(tx: Queryable, id: string, status: AppointmentStatus, at: Date): Promise<Appointment> {
  await tx.query(
    `UPDATE appointments SET status = $2,
            arrived_at = CASE WHEN $2 IN ('requested', 'booked', 'no_show') THEN NULL
                              WHEN $2 = 'cancelled' THEN arrived_at ELSE coalesce(arrived_at, $3) END,
            version = version + 1, updated_at = now()
     WHERE id = $1`,
    [id, status, at],
  );
  return (await findAppointment(tx, id))!;
}

export async function setUrgent(tx: Queryable, id: string, urgent: boolean): Promise<Appointment> {
  await tx.query(
    'UPDATE appointments SET urgent = $2, version = version + 1, updated_at = now() WHERE id = $1',
    [id, urgent],
  );
  return (await findAppointment(tx, id))!;
}

/** Keeps the tokens already given in step with their session after its hours change. */
export async function followSession(tx: Queryable, hoursIds: string[]): Promise<void> {
  await tx.query(
    `UPDATE appointments a SET starts_at = (a.visit_date + h.opens_at) AT TIME ZONE ${ZONE},
            ends_at = (a.visit_date + h.closes_at) AT TIME ZONE ${ZONE}, updated_at = now()
     FROM doctor_hours h
     WHERE h.id = a.doctor_hours_id AND h.id = ANY($1) AND a.token_no IS NOT NULL
       AND a.status IN ('requested', 'booked') AND a.visit_date >= (now() AT TIME ZONE ${ZONE})::date`,
    [hoursIds],
  );
}

/**
 * Coming visits the doctor will not be there for: outside their hours, in their time off, or
 * after they left. Staff have to call these patients.
 */
export async function countOutsideHours(tx: Queryable, doctorId: string): Promise<number> {
  const { rows } = await tx.query<{ count: number }>(
    `SELECT count(*) FROM appointments a
     CROSS JOIN LATERAL (SELECT a.starts_at AT TIME ZONE ${ZONE} AS starts, a.ends_at AT TIME ZONE ${ZONE} AS ends) l
     WHERE a.doctor_id = $1 AND a.status IN ('requested', 'booked') AND a.ends_at > now()
       AND (NOT EXISTS (SELECT 1 FROM users d WHERE d.id = a.doctor_id AND d.is_doctor AND d.active)
            OR NOT EXISTS (
              SELECT 1 FROM doctor_hours h
              WHERE h.doctor_id = a.doctor_id AND h.active AND h.weekday = extract(dow FROM l.starts)
                AND CASE WHEN a.token_no IS NULL THEN h.opens_at <= l.starts::time AND l.ends::time <= h.closes_at
                         ELSE h.id = a.doctor_hours_id AND h.booking_mode = 'token' END)
            OR EXISTS (
              SELECT 1 FROM time_off t
              WHERE t.doctor_id = a.doctor_id
                -- A token can wait for the rest of the session, a fixed time cannot.
                AND CASE WHEN a.token_no IS NULL THEN t.starts_at < a.ends_at AND a.starts_at < t.ends_at
                         ELSE t.starts_at <= a.starts_at AND a.ends_at <= t.ends_at END))`,
    [doctorId],
  );
  return rows[0]!.count;
}
