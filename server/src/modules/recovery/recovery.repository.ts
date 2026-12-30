// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import { ZONE } from '../../db/clinic-time.ts';
import type { Queryable } from '../../db/pool.ts';
import type { LatestFollowUp } from './recovery.rules.ts';
import type { FollowUp, LostPerson, NewFollowUp, Reason } from './recovery.schemas.ts';

const TODAY = `(now() AT TIME ZONE ${ZONE})::date`;

/** When a treatment plan names no gap between visits. */
const USUAL_GAP_DAYS = 14;
/** Someone who paid a part today is not avoiding the rest. */
const DUES_AFTER_DAYS = 7;

/**
 * Everyone who dropped out, one row for each reason. It is worked out from the records every time,
 * so it cannot go stale. Coming back, or having a visit booked, only counts with the same kind of
 * doctor: a fever does not bring anyone closer to finishing a root canal.
 */
const REASONS = `
  WITH attended AS (
    SELECT v.patient_id, d.specialty, (v.started_at AT TIME ZONE ${ZONE})::date AS day
    FROM visits v JOIN users d ON d.id = v.doctor_id
    UNION ALL
    SELECT a.patient_id, d.specialty, a.visit_date
    FROM appointments a JOIN users d ON d.id = a.doctor_id WHERE a.status IN ('arrived', 'with_doctor', 'done')
  ),
  coming AS (
    SELECT a.patient_id, d.specialty
    FROM appointments a JOIN users d ON d.id = a.doctor_id
    WHERE a.status IN ('requested', 'booked', 'arrived', 'with_doctor') AND a.visit_date >= ${TODAY}
  ),
  unfinished AS (
    SELECT t.patient_id, coalesce(s.specialty, d.specialty) AS specialty, t.title, t.sessions_planned AS planned,
           work.done, d.id AS doctor_id, d.name AS doctor_name,
           coalesce(work.last_day, t.started_on) + coalesce(t.gap_days, ${USUAL_GAP_DAYS}) AS since
    FROM treatments t
    JOIN users d ON d.id = t.doctor_id
    LEFT JOIN services s ON s.id = t.service_id
    CROSS JOIN LATERAL (
      SELECT count(*) AS done, max((v.started_at AT TIME ZONE ${ZONE})::date) AS last_day
      FROM visit_treatments w JOIN visits v ON v.id = w.visit_id
      WHERE w.treatment_id = t.id AND v.finished_at IS NOT NULL
    ) work
    WHERE t.status = 'active' AND work.done < t.sessions_planned
  ),
  -- A day that passed with nobody marking the patient as here counts as missed too.
  missed AS (
    SELECT DISTINCT ON (a.patient_id, d.specialty)
           a.patient_id, d.specialty, d.id AS doctor_id, d.name AS doctor_name, a.visit_date AS since
    FROM appointments a JOIN users d ON d.id = a.doctor_id
    WHERE a.status = 'no_show' OR (a.status = 'booked' AND a.visit_date < ${TODAY})
    ORDER BY a.patient_id, d.specialty, a.visit_date DESC
  ),
  asked_back AS (
    SELECT DISTINCT ON (v.patient_id, d.specialty)
           v.patient_id, d.specialty, d.id AS doctor_id, d.name AS doctor_name, v.return_by AS since,
           (v.started_at AT TIME ZONE ${ZONE})::date AS visited_on
    FROM visits v JOIN users d ON d.id = v.doctor_id
    WHERE v.return_by < ${TODAY} AND v.finished_at IS NOT NULL
    ORDER BY v.patient_id, d.specialty, v.started_at DESC
  ),
  owing AS (
    SELECT i.patient_id, sum(i.total - paid.amount) AS due, greatest(max(i.issued_on), max(paid.last_day)) AS since
    FROM invoices i
    CROSS JOIN LATERAL (
      SELECT coalesce(sum(p.amount), 0) AS amount, max((p.received_at AT TIME ZONE ${ZONE})::date) AS last_day
      FROM payments p WHERE p.invoice_id = i.id AND p.voided_at IS NULL
    ) paid
    WHERE i.status = 'open' GROUP BY i.patient_id
  ),
  reasons AS (
    SELECT u.patient_id, u.since, json_build_object('kind', 'treatment', 'since', u.since, 'title', u.title,
             'sessionsDone', u.done, 'sessionsPlanned', u.planned,
             'doctorId', u.doctor_id, 'doctorName', u.doctor_name) AS reason
    FROM unfinished u
    WHERE u.since < ${TODAY}
      AND NOT EXISTS (SELECT 1 FROM coming c WHERE c.patient_id = u.patient_id AND c.specialty = u.specialty)
    UNION ALL
    SELECT m.patient_id, m.since, json_build_object('kind', 'missed', 'since', m.since,
             'doctorId', m.doctor_id, 'doctorName', m.doctor_name)
    FROM missed m
    WHERE NOT EXISTS (SELECT 1 FROM coming c WHERE c.patient_id = m.patient_id AND c.specialty = m.specialty)
      AND NOT EXISTS (SELECT 1 FROM attended a
                      WHERE a.patient_id = m.patient_id AND a.specialty = m.specialty AND a.day >= m.since)
    UNION ALL
    SELECT b.patient_id, b.since, json_build_object('kind', 'check_up', 'since', b.since,
             'doctorId', b.doctor_id, 'doctorName', b.doctor_name)
    FROM asked_back b
    WHERE NOT EXISTS (SELECT 1 FROM coming c WHERE c.patient_id = b.patient_id AND c.specialty = b.specialty)
      AND NOT EXISTS (SELECT 1 FROM attended a
                      WHERE a.patient_id = b.patient_id AND a.specialty = b.specialty AND a.day > b.visited_on)
    UNION ALL
    -- Whoever comes for any visit passes the desk, where they can pay.
    SELECT o.patient_id, o.since, json_build_object('kind', 'dues', 'since', o.since, 'amount', o.due)
    FROM owing o
    WHERE o.due > 0 AND o.since <= ${TODAY} - ${DUES_AFTER_DAYS}
      AND NOT EXISTS (SELECT 1 FROM coming c WHERE c.patient_id = o.patient_id)
  )`;

const FOLLOW_UP = `f.action, f.note, f.snooze_until AS "snoozeUntil", (f.at AT TIME ZONE ${ZONE})::date AS "on",
  u.name AS "byName"`;

export interface Candidate {
  patient: LostPerson['patient'];
  reasons: Reason[];
  latest: LatestFollowUp | null;
}

const CANDIDATE = `json_build_object('id', p.id, 'fullName', p.full_name, 'phone', p.phone, 'whatsappOk', p.whatsapp_ok) AS patient,
  coalesce((SELECT json_agg(r.reason) FROM reasons r WHERE r.patient_id = p.id), '[]') AS reasons,
  (SELECT to_json(l) FROM (
     SELECT ${FOLLOW_UP},
            EXISTS (SELECT 1 FROM visits v WHERE v.patient_id = p.id AND v.started_at > f.at)
              OR EXISTS (SELECT 1 FROM appointments a WHERE a.patient_id = p.id AND a.created_at > f.at) AS "cameBack"
     FROM follow_ups f JOIN users u ON u.id = f.user_id
     WHERE f.patient_id = p.id ORDER BY f.at DESC, f.id DESC LIMIT 1) l) AS latest`;

/** Everyone with a reason, the latest to drop out first, as they are the likeliest to come back. */
export async function listCandidates(db: Queryable): Promise<Candidate[]> {
  const { rows } = await db.query<Candidate>(
    `${REASONS}
     SELECT ${CANDIDATE} FROM patients p
     JOIN (SELECT patient_id, max(since) AS since FROM reasons GROUP BY patient_id) lost ON lost.patient_id = p.id
     WHERE p.archived_at IS NULL ORDER BY lost.since DESC, p.full_name, p.id`,
  );
  return rows;
}

export async function findCandidate(db: Queryable, patientId: string): Promise<Candidate | null> {
  const { rows } = await db.query<Candidate>(`${REASONS} SELECT ${CANDIDATE} FROM patients p WHERE p.id = $1`, [patientId]);
  return rows[0] ?? null;
}

/** The latest first. */
export async function listFollowUps(db: Queryable, patientId: string, limit: number): Promise<FollowUp[]> {
  const { rows } = await db.query<FollowUp>(
    `SELECT ${FOLLOW_UP} FROM follow_ups f JOIN users u ON u.id = f.user_id
     WHERE f.patient_id = $1 ORDER BY f.at DESC, f.id DESC LIMIT $2`,
    [patientId, limit],
  );
  return rows;
}

export async function insertFollowUp(tx: Queryable, input: NewFollowUp, { userId, at }: { userId: string; at: Date }): Promise<void> {
  await tx.query(
    `INSERT INTO follow_ups (id, patient_id, action, note, snooze_until, user_id, at)
     VALUES ($1, $2, $3, $4, $5, $6, $7)`,
    [input.id, input.patientId, input.action, input.note, input.snoozeUntil, userId, at],
  );
}

/**
 * How many people were contacted in the last days, how many of those came to the clinic, and
 * what was received from them. Something counts when it follows the contact within `creditDays`.
 */
export async function sumResults(
  db: Queryable,
  { days, creditDays }: { days: number; creditDays: number },
): Promise<{ contacted: number; cameBack: number; received: number }> {
  const after = (patient: string, moment: string) => `EXISTS (
    SELECT 1 FROM follow_ups f WHERE f.patient_id = ${patient} AND f.action IN ('called', 'messaged')
      AND f.at < ${moment} AND f.at > ${moment} - make_interval(days => $2))`;
  const { rows } = await db.query<{ contacted: number; cameBack: number; received: number }>(
    `SELECT
       (SELECT count(DISTINCT patient_id) FROM follow_ups
        WHERE action IN ('called', 'messaged') AND at > now() - make_interval(days => $1)) AS contacted,
       (SELECT count(DISTINCT v.patient_id) FROM visits v
        WHERE v.started_at > now() - make_interval(days => $1) AND ${after('v.patient_id', 'v.started_at')}) AS "cameBack",
       (SELECT coalesce(sum(p.amount - coalesce((SELECT sum(r.amount) FROM payments r
                                                 WHERE r.refund_of = p.id AND r.voided_at IS NULL), 0)), 0)
        FROM payments p
        WHERE p.kind = 'payment' AND p.voided_at IS NULL AND p.received_at > now() - make_interval(days => $1)
          AND ${after('p.patient_id', 'p.received_at')}) AS received`,
    [days, creditDays],
  );
  return rows[0]!;
}
