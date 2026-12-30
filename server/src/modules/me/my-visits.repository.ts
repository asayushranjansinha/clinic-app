// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import { ZONE } from '../../db/clinic-time.ts';
import type { Queryable } from '../../db/pool.ts';
import type { MyVisit } from './me.schemas.ts';

const SELECT = `SELECT a.id, a.version, a.status, a.visit_date AS date,
    to_char(a.starts_at AT TIME ZONE ${ZONE}, 'HH24:MI') AS "startsAt",
    to_char(a.ends_at AT TIME ZONE ${ZONE}, 'HH24:MI') AS "endsAt", a.token_no AS "tokenNo", a.reason,
    json_build_object('id', d.id, 'name', d.name, 'specialty', d.specialty) AS doctor,
    json_build_object('id', p.id, 'fullName', p.full_name) AS person,
    a.status IN ('requested', 'booked')
      AND a.starts_at > now() + make_interval(hours => (SELECT change_notice_hours FROM clinic_settings)) AS "canChange"
  FROM appointments a JOIN patients p ON p.id = a.patient_id AND p.archived_at IS NULL JOIN users d ON d.id = a.doctor_id`;

/** The visits of everyone under a login, the latest first. */
export async function listMyVisits(db: Queryable, userId: string, limit: number): Promise<MyVisit[]> {
  const { rows } = await db.query<MyVisit>(`${SELECT} WHERE p.user_id = $1 ORDER BY a.starts_at DESC, a.id LIMIT $2`, [
    userId,
    limit,
  ]);
  return rows;
}

export async function findMyVisit(db: Queryable, userId: string, id: string): Promise<MyVisit | null> {
  const { rows } = await db.query<MyVisit>(`${SELECT} WHERE p.user_id = $1 AND a.id = $2`, [userId, id]);
  return rows[0] ?? null;
}

export async function findNoticeHours(db: Queryable): Promise<number> {
  const { rows } = await db.query<{ hours: number }>('SELECT change_notice_hours AS hours FROM clinic_settings');
  return rows[0]!.hours;
}

/** Visits still to come: those of one patient, and those the whole login has asked for but not got yet. */
export async function countComing(
  db: Queryable,
  { userId, patientId }: { userId: string; patientId: string },
): Promise<{ ofPatient: number; requested: number }> {
  const { rows } = await db.query<{ ofPatient: number; requested: number }>(
    `SELECT count(*) FILTER (WHERE a.patient_id = $2) AS "ofPatient",
            count(*) FILTER (WHERE a.status = 'requested') AS requested
     FROM appointments a JOIN patients p ON p.id = a.patient_id
     WHERE p.user_id = $1 AND a.status IN ('requested', 'booked') AND a.ends_at > now()`,
    [userId, patientId],
  );
  return rows[0]!;
}
