// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import type { Queryable } from '../../db/pool.ts';
import type { PushContent } from '../../push/sender.ts';
import type { Audience } from '../sessions/sessions.schemas.ts';

/** One side of the app, on every phone where this person is signed in to it. */
export interface Reader {
  userId: string;
  audience: Audience;
}

const CAN_NOTIFY = 'v.push_token IS NOT NULL AND v.revoked_at IS NULL AND v.expires_at > now()';

/** True when the person in this column has the patient side on a phone with notifications on. */
export const hasPatientApp = (userId: string) =>
  `EXISTS (SELECT 1 FROM devices v WHERE v.user_id = ${userId} AND v.audience = 'patient' AND ${CAN_NOTIFY})`;

/** A phone shows news only for whoever signed in on it last. */
export async function savePushToken(tx: Queryable, deviceId: string, token: string | null): Promise<void> {
  if (token) await tx.query('UPDATE devices SET push_token = NULL WHERE push_token = $1 AND id <> $2', [token, deviceId]);
  await tx.query('UPDATE devices SET push_token = $2 WHERE id = $1', [deviceId, token]);
}

export async function listTokens(db: Queryable, { userId, audience }: Reader): Promise<string[]> {
  const { rows } = await db.query<{ token: string }>(
    `SELECT v.push_token AS token FROM devices v JOIN users u ON u.id = v.user_id AND u.active
     WHERE v.user_id = $1 AND v.audience = $2 AND ${CAN_NOTIFY}`,
    [userId, audience],
  );
  return rows.map(({ token }) => token);
}

export async function forgetTokens(db: Queryable, tokens: string[]): Promise<void> {
  await db.query('UPDATE devices SET push_token = NULL WHERE push_token = ANY($1)', [tokens]);
}

export interface NewNotification extends PushContent {
  kind: string;
  sourceId: string | null;
  dedupeKey: string | null;
  delaySeconds: number;
  usefulMinutes: number;
}

const COLUMNS = `INSERT INTO notifications
  (id, user_id, audience, kind, title, body, link, source_id, dedupe_key, next_try_at, expires_at)`;
const VALUES = `$1, $2, $3, $4, $5, $6, now() + make_interval(secs => $7), now() + make_interval(mins => $8)`;
const valuesOf = (one: NewNotification) => [
  one.kind,
  one.title,
  one.body,
  one.link,
  one.sourceId,
  one.dedupeKey,
  one.delaySeconds,
  one.usefulMinutes,
];

/** Queues news for the login a patient belongs to, if it has the app. */
export async function insertForPatient(
  tx: Queryable,
  patientId: string,
  { confirmedOnly }: { confirmedOnly: boolean },
  notification: NewNotification,
): Promise<void> {
  await tx.query(
    `${COLUMNS} SELECT uuidv7(), p.user_id, 'patient', ${VALUES} FROM patients p
     WHERE p.id = $9 AND p.archived_at IS NULL AND (p.access_confirmed_at IS NOT NULL OR NOT $10)
       AND ${hasPatientApp('p.user_id')}
     ON CONFLICT (dedupe_key) DO NOTHING`,
    [...valuesOf(notification), patientId, confirmedOnly],
  );
}

/** Queues news for everyone who runs the front desk: reception, and the owner. */
export async function insertForDesk(tx: Queryable, notification: NewNotification): Promise<void> {
  await tx.query(
    `${COLUMNS} SELECT uuidv7(), u.id, 'staff', ${VALUES} FROM users u
     WHERE u.active AND (u.is_reception OR u.is_owner)
       AND EXISTS (SELECT 1 FROM devices v WHERE v.user_id = u.id AND v.audience = 'staff' AND ${CAN_NOTIFY})`,
    valuesOf(notification),
  );
}

/** Drops news that has not gone out yet, because what it was about was taken back. */
export async function skipAbout(tx: Queryable, sourceId: string): Promise<void> {
  await tx.query(
    "UPDATE notifications SET status = 'skipped', error = 'taken_back', updated_at = now() WHERE source_id = $1 AND status = 'queued'",
    [sourceId],
  );
}

// Delivery ---------------------------------------------------------------------

export interface QueuedNotification extends PushContent, Reader {
  id: string;
  kind: string;
  attempts: number;
  expiresAt: Date;
}

/** Takes the next notification, so that no other worker can. */
export async function takeNext(db: Queryable): Promise<QueuedNotification | null> {
  const { rows } = await db.query<QueuedNotification>(
    `UPDATE notifications n SET status = 'sending', attempts = attempts + 1, updated_at = now()
     FROM (SELECT id FROM notifications WHERE status = 'queued' AND next_try_at <= now() AND expires_at > now()
           ORDER BY next_try_at, id LIMIT 1 FOR UPDATE SKIP LOCKED) next
     WHERE n.id = next.id
     RETURNING n.id, n.user_id AS "userId", n.audience, n.kind, n.title, n.body, n.link, n.attempts, n.expires_at AS "expiresAt"`,
  );
  return rows[0] ?? null;
}

/** Three documents shared together are one piece of news. */
export async function skipRepeats(db: Queryable, { id, userId, audience, kind, link }: QueuedNotification): Promise<void> {
  await db.query(
    `UPDATE notifications SET status = 'skipped', error = 'said_together', updated_at = now()
     WHERE status = 'queued' AND user_id = $2 AND audience = $3 AND kind = $4 AND link = $5 AND id <> $1`,
    [id, userId, audience, kind, link],
  );
}

export async function finish(db: Queryable, id: string, status: 'sent' | 'failed', error: string | null): Promise<void> {
  await db.query('UPDATE notifications SET status = $2, error = $3, updated_at = now() WHERE id = $1', [id, status, error]);
}

export async function tryLater(db: Queryable, id: string, error: string, minutes: number): Promise<void> {
  await db.query(
    `UPDATE notifications SET status = 'queued', error = $2, next_try_at = now() + make_interval(mins => $3), updated_at = now()
     WHERE id = $1`,
    [id, error, minutes],
  );
}

/** Puts aside what came too late, and takes up again what a restart cut off: a repeat replaces the first one. */
export async function tidyQueue(db: Queryable, cutOffAfterMinutes: number): Promise<void> {
  await db.query(
    "UPDATE notifications SET status = 'queued' WHERE status = 'sending' AND updated_at < now() - make_interval(mins => $1)",
    [cutOffAfterMinutes],
  );
  await db.query(
    `UPDATE notifications SET status = 'skipped', error = coalesce(error, 'outdated'), updated_at = now()
     WHERE status = 'queued' AND expires_at <= now()`,
  );
}

export async function deleteOld(db: Queryable, days: number): Promise<void> {
  await db.query('DELETE FROM notifications WHERE created_at < now() - make_interval(days => $1)', [days]);
}

// Receipts ---------------------------------------------------------------------

export async function insertTicket(db: Queryable, id: string, token: string): Promise<void> {
  await db.query('INSERT INTO push_tickets (id, token) VALUES ($1, $2) ON CONFLICT DO NOTHING', [id, token]);
}

export async function listTickets(db: Queryable, olderThanMinutes: number): Promise<{ id: string; token: string }[]> {
  const { rows } = await db.query<{ id: string; token: string }>(
    'SELECT id, token FROM push_tickets WHERE sent_at < now() - make_interval(mins => $1) ORDER BY sent_at LIMIT 1000',
    [olderThanMinutes],
  );
  return rows;
}

export async function deleteTickets(db: Queryable, ids: string[], olderThanHours: number): Promise<void> {
  await db.query('DELETE FROM push_tickets WHERE id = ANY($1) OR sent_at < now() - make_interval(hours => $2)', [
    ids,
    olderThanHours,
  ]);
}
