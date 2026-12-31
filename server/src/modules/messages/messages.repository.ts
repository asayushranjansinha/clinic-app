// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import { ZONE } from '../../db/clinic-time.ts';
import type { Queryable } from '../../db/pool.ts';
import { hasPatientApp } from '../notifications/notifications.repository.ts';
import type { MessageKind } from './templates.ts';

/** A visit whose patient can be told about it. */
export interface Recipient {
  appointmentId: string;
  patientId: string;
  patientName: string;
  doctorName: string;
  clinicName: string;
  clinicPhone: string;
  /** "Friday 2 January" */
  day: string;
  /** "10:30 AM" */
  time: string;
  tokenNo: number | null;
  startsAt: Date;
  endsAt: Date;
}

const HAS_WHATSAPP = 'p.whatsapp_ok AND p.phone IS NOT NULL';
/** Still on the patient list, and either has the app with notifications on or said yes to WhatsApp. */
const REACHABLE = `p.archived_at IS NULL AND ((${HAS_WHATSAPP}) OR ${hasPatientApp('p.user_id')})`;

const RECIPIENT = `SELECT a.id AS "appointmentId", p.id AS "patientId", p.full_name AS "patientName", d.name AS "doctorName",
    c.name AS "clinicName", c.phone AS "clinicPhone",
    to_char(a.starts_at AT TIME ZONE c.timezone, 'FMDay FMDD FMMonth') AS day,
    to_char(a.starts_at AT TIME ZONE c.timezone, 'FMHH12:MI AM') AS time,
    a.token_no AS "tokenNo", a.starts_at AS "startsAt", a.ends_at AS "endsAt"
  FROM appointments a JOIN patients p ON p.id = a.patient_id JOIN users d ON d.id = a.doctor_id CROSS JOIN clinic_settings c
  WHERE ${REACHABLE}`;

/** Tomorrow's visits, except those booked today: these patients have only just heard the time. */
export async function listToRemind(db: Queryable): Promise<Recipient[]> {
  const { rows } = await db.query<Recipient>(
    `${RECIPIENT} AND a.status = 'booked' AND a.visit_date = (now() AT TIME ZONE c.timezone)::date + 1
       AND (a.created_at AT TIME ZONE c.timezone)::date < (now() AT TIME ZONE c.timezone)::date
       AND NOT EXISTS (SELECT 1 FROM messages m
                       WHERE m.appointment_id = a.id AND m.kind = 'visit_reminder' AND m.visit_at = a.starts_at)
     ORDER BY a.starts_at`,
  );
  return rows;
}

/** Patients on their way to a doctor today, in the session that ends at this time. Those already here can see for themselves. */
export async function listExpected(
  db: Queryable,
  { doctorId, day, until }: { doctorId: string; day: string; until: string },
): Promise<Recipient[]> {
  const { rows } = await db.query<Recipient>(
    `${RECIPIENT} AND a.status = 'booked' AND a.doctor_id = $1 AND a.visit_date = $2 AND a.visit_date = (now() AT TIME ZONE c.timezone)::date
       AND (a.starts_at AT TIME ZONE c.timezone)::time < $3::time AND a.ends_at > now()
     ORDER BY a.starts_at`,
    [doctorId, day, until],
  );
  return rows;
}

/** The patient of one visit, unless the visit is over or they cannot be written to. */
export async function findRecipient(db: Queryable, appointmentId: string): Promise<Recipient | null> {
  const { rows } = await db.query<Recipient>(`${RECIPIENT} AND a.id = $1 AND a.ends_at > now()`, [appointmentId]);
  return rows[0] ?? null;
}

/** Of these visits, the ones whose patient was last told that the doctor is late. */
export async function listToldLate(db: Queryable, appointmentIds: string[]): Promise<string[]> {
  const { rows } = await db.query<{ id: string }>(
    `SELECT id FROM (
       SELECT DISTINCT ON (appointment_id) appointment_id AS id, kind FROM messages
       WHERE appointment_id = ANY($1) AND kind IN ('doctor_late', 'doctor_on_time')
         AND status IN ('sending', 'sent', 'delivered', 'read')
       ORDER BY appointment_id, created_at DESC, id DESC) last
     WHERE kind = 'doctor_late'`,
    [appointmentIds],
  );
  return rows.map(({ id }) => id);
}

export interface NewMessage {
  id: string;
  kind: MessageKind;
  recipient: Recipient;
  params: string[];
  body: string;
  dedupeKey: string | null;
  delaySeconds: number;
  /** The clinic's time of day after which it is no longer polite to send. Otherwise, the end of the visit. */
  notAfter: string | null;
  sentBy: string | null;
}

export async function insertMessage(tx: Queryable, message: NewMessage): Promise<boolean> {
  const { recipient } = message;
  const { rowCount } = await tx.query(
    `INSERT INTO messages (id, patient_id, appointment_id, visit_at, kind, params, body, dedupe_key, next_try_at, expires_at, sent_by)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, now() + make_interval(secs => $9),
             coalesce(((now() AT TIME ZONE ${ZONE})::date + $10::time) AT TIME ZONE ${ZONE}, $11), $12)
     ON CONFLICT (dedupe_key) DO NOTHING`,
    [
      message.id,
      recipient.patientId,
      recipient.appointmentId,
      recipient.startsAt,
      message.kind,
      message.params,
      message.body,
      message.dedupeKey,
      message.delaySeconds,
      message.notAfter,
      recipient.endsAt,
      message.sentBy,
    ],
  );
  return Boolean(rowCount);
}

/** Drops news about a doctor's delay that has not gone out yet, because newer news replaces it. */
export async function skipDelayNews(tx: Queryable, doctorId: string, day: string): Promise<void> {
  await tx.query(
    `UPDATE messages m SET status = 'skipped', error = 'replaced', updated_at = now()
     FROM appointments a WHERE a.id = m.appointment_id AND a.doctor_id = $1 AND a.visit_date = $2
       AND m.kind IN ('doctor_late', 'doctor_on_time') AND m.status = 'queued'`,
    [doctorId, day],
  );
}

/** Drops what has not gone out yet about a visit that has just changed. */
export async function skipVisitNews(tx: Queryable, appointmentId: string): Promise<void> {
  await tx.query(
    `UPDATE messages SET status = 'skipped', error = 'replaced', updated_at = now()
     WHERE appointment_id = $1 AND status = 'queued'`,
    [appointmentId],
  );
}

// Delivery ---------------------------------------------------------------------

/** The visit is as the message says: still at that time, and still booked, or still cancelled. */
const STILL_TRUE = `EXISTS (SELECT 1 FROM appointments a JOIN patients p ON p.id = a.patient_id
  WHERE a.id = m.appointment_id AND a.starts_at = m.visit_at
    AND a.status = CASE m.kind WHEN 'visit_cancelled' THEN 'cancelled' ELSE 'booked' END AND ${REACHABLE})`;

export interface Outgoing {
  id: string;
  kind: MessageKind;
  appointmentId: string;
  /** The patient's login, which may have the app. */
  userId: string | null;
  /** Null when the patient did not agree to WhatsApp. */
  phone: string | null;
  params: string[];
  attempts: number;
  expiresAt: Date;
}

/**
 * Takes the next message, so that no other worker can. It counts as being sent from here on:
 * if the server stops now, nobody can tell whether it went out, and it is not sent again.
 */
export async function takeNext(db: Queryable): Promise<Outgoing | null> {
  const { rows } = await db.query<Outgoing>(
    `UPDATE messages m SET status = 'sending', attempts = attempts + 1, updated_at = now()
     FROM (SELECT m.id, p.user_id, CASE WHEN ${HAS_WHATSAPP} THEN p.phone END AS phone
           FROM messages m JOIN appointments a ON a.id = m.appointment_id JOIN patients p ON p.id = a.patient_id
           WHERE m.status = 'queued' AND m.next_try_at <= now() AND m.expires_at > now() AND ${STILL_TRUE}
           ORDER BY m.next_try_at LIMIT 1 FOR UPDATE OF m SKIP LOCKED) next
     WHERE m.id = next.id
     RETURNING m.id, m.kind, m.appointment_id AS "appointmentId", next.user_id AS "userId", next.phone, m.params,
               m.attempts, m.expires_at AS "expiresAt"`,
  );
  return rows[0] ?? null;
}

/** Puts aside messages that came too late, or that are no longer true. */
export async function skipOutdated(db: Queryable): Promise<void> {
  await db.query(
    `UPDATE messages m SET status = 'skipped', error = coalesce(m.error, 'outdated'), updated_at = now()
     WHERE m.status = 'queued' AND (m.expires_at <= now() OR NOT ${STILL_TRUE})`,
  );
}

/** A message still "being sent" after this long was cut off by a restart. */
export async function failInterrupted(db: Queryable, afterMinutes: number): Promise<void> {
  await db.query(
    `UPDATE messages SET status = 'failed', error = 'no_answer', updated_at = now()
     WHERE status = 'sending' AND updated_at < now() - make_interval(mins => $1)`,
    [afterMinutes],
  );
}

/** The delivery report can arrive before WhatsApp's own answer, so it is never overwritten here. */
export async function markSent(db: Queryable, id: string, providerId: string | null): Promise<void> {
  await db.query(
    `UPDATE messages SET provider_id = $2, status = CASE WHEN status = 'sending' THEN 'sent' ELSE status END,
            error = NULL, updated_at = now() WHERE id = $1`,
    [id, providerId],
  );
}

/** Shown on the patient's phone by the app, so WhatsApp is not needed. Keeps what it said there. */
export async function markShown(db: Queryable, id: string, body: string): Promise<void> {
  await db.query(
    "UPDATE messages SET status = 'sent', channel = 'app', body = $2, error = NULL, updated_at = now() WHERE id = $1",
    [id, body],
  );
}

export async function markFailed(db: Queryable, id: string, error: string): Promise<void> {
  await db.query(
    "UPDATE messages SET status = 'failed', error = $2, updated_at = now() WHERE id = $1 AND status = 'sending'",
    [id, error],
  );
}

export async function tryLater(db: Queryable, id: string, error: string, minutes: number): Promise<void> {
  await db.query(
    `UPDATE messages SET status = 'queued', error = $2, next_try_at = now() + make_interval(mins => $3), updated_at = now()
     WHERE id = $1 AND status = 'sending'`,
    [id, error, minutes],
  );
}

export interface DeliveryReport {
  providerId: string;
  /** Our own id, sent along with the message. */
  messageId: string | null;
  status: 'sent' | 'delivered' | 'read' | 'failed';
  error: string | null;
}

/** Reports can repeat and arrive in any order, so a message only ever moves forward. */
export async function applyReport(db: Queryable, report: DeliveryReport): Promise<void> {
  await db.query(
    `UPDATE messages SET status = $3, provider_id = coalesce(provider_id, $1), error = $4, updated_at = now()
     WHERE (provider_id = $1 OR (provider_id IS NULL AND id = $2))
       AND CASE WHEN $3 = 'failed' THEN status IN ('sending', 'sent')
                ELSE array_position(ARRAY['sending', 'failed', 'sent', 'delivered', 'read'], status)
                   < array_position(ARRAY['sending', 'failed', 'sent', 'delivered', 'read'], $3) END`,
    [report.providerId, report.messageId, report.status, report.error],
  );
}
