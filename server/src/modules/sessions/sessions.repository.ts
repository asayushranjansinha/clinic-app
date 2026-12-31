// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import type { Queryable } from '../../db/pool.ts';
import type { Audience, Session } from './sessions.schemas.ts';

interface NewDevice {
  id: string;
  userId: string;
  audience: Audience;
  name: string;
  tokenHash: Buffer;
  validDays: number;
}

export async function insertDevice(db: Queryable, device: NewDevice): Promise<void> {
  await db.query(
    `INSERT INTO devices (id, user_id, audience, name, refresh_token_hash, expires_at)
     VALUES ($1, $2, $3, $4, $5, now() + make_interval(days => $6))`,
    [device.id, device.userId, device.audience, device.name, device.tokenHash, device.validDays],
  );
  await db.query('UPDATE users SET last_login_at = now() WHERE id = $1', [device.userId]);
}

/** The session on a phone that is still signed in, with the person's current roles. */
export async function findActiveSession(db: Queryable, deviceId: string): Promise<Session | null> {
  const { rows } = await db.query(
    `SELECT d.id, d.audience, d.user_id, u.name, u.phone, u.specialty, u.is_owner, u.is_doctor, u.is_reception,
            EXISTS (SELECT 1 FROM current_legal_documents c WHERE NOT EXISTS (
              SELECT 1 FROM legal_acceptances a WHERE a.user_id = u.id AND a.document_id = c.id)) AS terms_pending
     FROM devices d JOIN users u ON u.id = d.user_id
     WHERE d.id = $1 AND d.revoked_at IS NULL AND d.expires_at > now() AND u.active`,
    [deviceId],
  );
  const row = rows[0];
  if (!row) return null;
  return {
    deviceId: row.id,
    audience: row.audience,
    user: {
      id: row.user_id,
      name: row.name,
      phone: row.phone,
      specialty: row.specialty,
      isOwner: row.is_owner,
      isDoctor: row.is_doctor,
      isReception: row.is_reception,
    },
    termsPending: row.terms_pending,
  };
}

export interface TokenHashes {
  current: Buffer;
  previous: Buffer | null;
  inGrace: boolean;
}

export async function lockTokenHashes(
  tx: Queryable,
  deviceId: string,
  graceSeconds: number,
): Promise<TokenHashes | null> {
  const { rows } = await tx.query<TokenHashes>(
    `SELECT refresh_token_hash AS current, previous_token_hash AS previous,
            rotated_at > now() - make_interval(secs => $2) AS "inGrace"
     FROM devices WHERE id = $1 AND revoked_at IS NULL FOR UPDATE`,
    [deviceId, graceSeconds],
  );
  return rows[0] ?? null;
}

export async function rotateToken(
  tx: Queryable,
  deviceId: string,
  { previous, next, validDays }: { previous: Buffer; next: Buffer; validDays: number },
): Promise<void> {
  await tx.query(
    `UPDATE devices SET previous_token_hash = $2, refresh_token_hash = $3, rotated_at = now(),
            last_seen_at = now(), expires_at = now() + make_interval(days => $4)
     WHERE id = $1`,
    [deviceId, previous, next, validDays],
  );
}

/** Returns false if the phone was already signed out. */
export async function revokeDevice(db: Queryable, deviceId: string): Promise<boolean> {
  const { rowCount } = await db.query('UPDATE devices SET revoked_at = now(), push_token = NULL WHERE id = $1 AND revoked_at IS NULL', [
    deviceId,
  ]);
  return Boolean(rowCount);
}

export async function revokeAllDevices(db: Queryable, userId: string): Promise<void> {
  await db.query('UPDATE devices SET revoked_at = now(), push_token = NULL WHERE user_id = $1 AND revoked_at IS NULL', [userId]);
}
