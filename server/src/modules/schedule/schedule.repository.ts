// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import { uuidv7 } from '@clinic/shared';
import { ZONE } from '../../db/clinic-time.ts';
import type { Queryable } from '../../db/pool.ts';
import type { Delay, Doctor, Hours, NewHours, NewTimeOff, TimeOff } from './schedule.schemas.ts';

const HOURS = `h.id, h.version, h.weekday, to_char(h.opens_at, 'HH24:MI') AS "opensAt",
  to_char(h.closes_at, 'HH24:MI') AS "closesAt", h.booking_mode AS "bookingMode",
  h.slot_minutes AS "slotMinutes", h.max_tokens AS "maxTokens"`;

/**
 * Time off is stored as moments: a whole day runs from midnight to midnight. This turns
 * it back into the days, and the times if only a part of a day is off.
 */
const TIME_OFF = `t.id, t.reason, to_char(l.starts, 'YYYY-MM-DD') AS "firstDay",
  to_char(l.ends - interval '1 microsecond', 'YYYY-MM-DD') AS "lastDay",
  CASE WHEN NOT l.whole_days THEN to_char(l.starts, 'HH24:MI') END AS "fromTime",
  CASE WHEN NOT l.whole_days THEN to_char(l.ends, 'HH24:MI') END AS "toTime"`;
const TIME_OFF_FROM = `time_off t
  CROSS JOIN LATERAL (SELECT t.starts_at AT TIME ZONE ${ZONE} AS starts, t.ends_at AT TIME ZONE ${ZONE} AS ends) m
  CROSS JOIN LATERAL (SELECT m.starts, m.ends, m.starts::time = '00:00' AND m.ends::time = '00:00' AS whole_days) l`;

const ACTIVE_DOCTORS = `SELECT u.id, u.name, u.specialty, u.registration_no AS "registrationNo",
    coalesce((SELECT json_agg(o ORDER BY o.weekday, o."opensAt")
              FROM (SELECT ${HOURS} FROM doctor_hours h WHERE h.doctor_id = u.id AND h.active) o), '[]') AS hours,
    coalesce((SELECT json_agg(o ORDER BY o."firstDay", o."fromTime")
              FROM (SELECT ${TIME_OFF} FROM ${TIME_OFF_FROM}
               WHERE t.doctor_id = u.id AND t.ends_at > now()) o), '[]') AS "timeOff",
    -- Gone once the late session must be over.
    (SELECT json_build_object('minutes', l.minutes, 'until', to_char(l.session_ends, 'HH24:MI'))
     FROM doctor_delays l CROSS JOIN (SELECT now() AT TIME ZONE ${ZONE} AS wall) clock
     WHERE l.doctor_id = u.id AND l.day = clock.wall::date
       AND l.day + l.session_ends + make_interval(mins => l.minutes) > clock.wall) AS delay
  FROM users u WHERE u.is_doctor AND u.active`;

/** Everyone who sees patients, with their weekly hours and the time off still to come. */
export async function listDoctors(db: Queryable): Promise<Doctor[]> {
  const { rows } = await db.query<Doctor>(`${ACTIVE_DOCTORS} ORDER BY u.name`);
  return rows;
}

export async function findDoctor(db: Queryable, id: string): Promise<Doctor | null> {
  const { rows } = await db.query<Doctor>(`${ACTIVE_DOCTORS} AND u.id = $1`, [id]);
  return rows[0] ?? null;
}

export async function lockHours(tx: Queryable, doctorId: string, ids: string[]): Promise<Hours[]> {
  const { rows } = await tx.query<Hours>(
    `SELECT ${HOURS} FROM doctor_hours h WHERE h.doctor_id = $1 AND h.id = ANY($2) AND h.active FOR UPDATE`,
    [doctorId, ids],
  );
  return rows;
}

export async function insertHours(
  tx: Queryable,
  { doctorId, weekday, hours }: { doctorId: string; weekday: number; hours: NewHours },
): Promise<Hours> {
  const { rows } = await tx.query<Hours>(
    `INSERT INTO doctor_hours AS h
       (id, doctor_id, weekday, opens_at, closes_at, booking_mode, slot_minutes, max_tokens)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8) RETURNING ${HOURS}`,
    [uuidv7(), doctorId, weekday, ...valuesOf(hours)],
  );
  return rows[0]!;
}

/** Keeps the row, so tokens already given for it stay attached. */
export async function updateHours(tx: Queryable, id: string, hours: NewHours): Promise<Hours> {
  const { rows } = await tx.query<Hours>(
    `UPDATE doctor_hours h SET opens_at = $2, closes_at = $3, booking_mode = $4, slot_minutes = $5, max_tokens = $6,
            active = true, version = version + 1
     WHERE id = $1 RETURNING ${HOURS}`,
    [id, ...valuesOf(hours)],
  );
  return rows[0]!;
}

export async function deactivateHours(tx: Queryable, ids: string[]): Promise<void> {
  await tx.query('UPDATE doctor_hours SET active = false, version = version + 1 WHERE id = ANY($1)', [ids]);
}

/** Returns null, and saves nothing, when the time off is already over. */
export async function insertTimeOff(tx: Queryable, off: NewTimeOff, createdBy: string): Promise<TimeOff | null> {
  const { rowCount } = await tx.query(
    `INSERT INTO time_off (id, doctor_id, starts_at, ends_at, reason, created_by)
     SELECT $1, $2, starts, ends, $7, $8
     FROM (SELECT ($3::date + coalesce($5::time, '00:00')) AT TIME ZONE ${ZONE} AS starts,
                  (CASE WHEN $6::time IS NULL THEN $4::date + 1 + time '00:00' ELSE $4::date + $6::time END)
                    AT TIME ZONE ${ZONE} AS ends) moments
     WHERE ends > now()`,
    [off.id, off.doctorId, off.firstDay, off.lastDay, off.fromTime, off.toTime, off.reason, createdBy],
  );
  return rowCount ? ((await findTimeOff(tx, off.id))?.timeOff ?? null) : null;
}

export async function findTimeOff(
  db: Queryable,
  id: string,
): Promise<{ doctorId: string; timeOff: TimeOff } | null> {
  const { rows } = await db.query<TimeOff & { doctorId: string }>(
    `SELECT t.doctor_id AS "doctorId", ${TIME_OFF} FROM ${TIME_OFF_FROM} WHERE t.id = $1`,
    [id],
  );
  if (!rows[0]) return null;
  const { doctorId, ...timeOff } = rows[0];
  return { doctorId, timeOff };
}

export async function deleteTimeOff(tx: Queryable, id: string): Promise<void> {
  await tx.query('DELETE FROM time_off WHERE id = $1', [id]);
}

/** Without a delay, the doctor is on time again. */
export async function saveDelay(
  tx: Queryable,
  { doctorId, day, delay, setBy }: { doctorId: string; day: string; delay: Delay | null; setBy: string },
): Promise<void> {
  if (!delay) {
    await tx.query('DELETE FROM doctor_delays WHERE doctor_id = $1 AND day = $2', [doctorId, day]);
    return;
  }
  await tx.query(
    `INSERT INTO doctor_delays (doctor_id, day, minutes, session_ends, set_by) VALUES ($1, $2, $3, $4, $5)
     ON CONFLICT (doctor_id, day) DO UPDATE SET minutes = excluded.minutes, session_ends = excluded.session_ends,
       set_by = excluded.set_by, set_at = now()`,
    [doctorId, day, delay.minutes, delay.until, setBy],
  );
}

function valuesOf({ opensAt, closesAt, bookingMode, slotMinutes, maxTokens }: NewHours): unknown[] {
  return [opensAt, closesAt, bookingMode, slotMinutes, maxTokens];
}
