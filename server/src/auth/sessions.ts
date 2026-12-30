// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import { isStaff, type Roles, uuidv7 } from '@clinic/shared';
import { jwtVerify, SignJWT } from 'jose';
import { type Pool, type Queryable, transaction } from '../db.ts';
import { AppError } from '../errors.ts';

export type Audience = 'staff' | 'patient';

export interface SessionUser extends Roles {
  id: string;
  name: string;
  phone: string;
  specialty: string | null;
}

export interface Session {
  deviceId: string;
  audience: Audience;
  user: SessionUser;
  /** True until this person accepts the current terms and privacy policy. */
  termsPending: boolean;
}

export interface Tokens {
  accessToken: string;
  refreshToken: string;
}

const ACCESS_MINUTES = 15;
const REFRESH_DAYS: Record<Audience, number> = { staff: 30, patient: 180 };
/** How long the previous refresh token still works, for replies lost on a bad network. */
const ROTATION_GRACE_SECONDS = 60;

interface DeviceRow {
  id: string;
  audience: Audience;
  user_id: string;
  name: string;
  phone: string;
  specialty: string | null;
  is_owner: boolean;
  is_doctor: boolean;
  is_reception: boolean;
  terms_pending: boolean;
}

const ACTIVE_DEVICE = `
  SELECT d.id, d.audience, d.user_id, u.name, u.phone, u.specialty, u.is_owner, u.is_doctor, u.is_reception,
         EXISTS (SELECT 1 FROM current_legal_documents c WHERE NOT EXISTS (
           SELECT 1 FROM legal_acceptances a WHERE a.user_id = u.id AND a.document_id = c.id)) AS terms_pending
  FROM devices d JOIN users u ON u.id = d.user_id
  WHERE d.id = $1 AND d.revoked_at IS NULL AND d.expires_at > now() AND u.active`;

export class Sessions {
  readonly #pool: Pool;
  readonly #key: Uint8Array;

  constructor(pool: Pool, secret: string) {
    this.#pool = pool;
    this.#key = new TextEncoder().encode(secret);
  }

  async start(userId: string, audience: Audience, deviceName: string): Promise<{ session: Session; tokens: Tokens }> {
    const deviceId = uuidv7();
    const secret = randomBytes(32);
    await transaction(this.#pool, async (tx) => {
      await tx.query(
        `INSERT INTO devices (id, user_id, audience, name, refresh_token_hash, expires_at)
         VALUES ($1, $2, $3, $4, $5, now() + make_interval(days => $6))`,
        [deviceId, userId, audience, deviceName, sha256(secret), REFRESH_DAYS[audience]],
      );
      await tx.query('UPDATE users SET last_login_at = now() WHERE id = $1', [userId]);
    });
    const session = await this.load(deviceId);
    return { session, tokens: await this.#tokens(deviceId, secret) };
  }

  /**
   * Swaps a refresh token for a new pair. An old token seen after the grace period
   * means a copy exists, so the whole session ends.
   */
  async refresh(refreshToken: string): Promise<{ session: Session; tokens: Tokens }> {
    const [deviceId = '', encoded = ''] = refreshToken.split('.');
    if (!/^[0-9a-f-]{36}$/.test(deviceId)) throw signedOut();
    const presented = sha256(Buffer.from(encoded, 'base64url'));
    const next = randomBytes(32);

    const session = await transaction(this.#pool, async (tx) => {
      const { rows } = await tx.query<{ current: Buffer; previous: Buffer | null; in_grace: boolean }>(
        `SELECT refresh_token_hash AS current, previous_token_hash AS previous,
                rotated_at > now() - make_interval(secs => $2) AS in_grace
         FROM devices WHERE id = $1 AND revoked_at IS NULL FOR UPDATE`,
        [deviceId, ROTATION_GRACE_SECONDS],
      );
      const device = rows[0];
      if (!device) return null;
      const isCurrent = timingSafeEqual(device.current, presented);
      const isPrevious = device.previous !== null && timingSafeEqual(device.previous, presented);
      if (!isCurrent && !(isPrevious && device.in_grace)) {
        if (isPrevious) await tx.query('UPDATE devices SET revoked_at = now() WHERE id = $1', [deviceId]);
        return null;
      }
      const loaded = await this.#load(tx, deviceId);
      await tx.query(
        `UPDATE devices SET previous_token_hash = $2, refresh_token_hash = $3, rotated_at = now(),
                last_seen_at = now(), expires_at = now() + make_interval(days => $4)
         WHERE id = $1`,
        [deviceId, presented, sha256(next), REFRESH_DAYS[loaded.audience]],
      );
      return loaded;
    });
    if (!session) throw signedOut();
    return { session, tokens: await this.#tokens(deviceId, next) };
  }

  /** Checks the device on every request, so signing out a lost phone works at once. */
  async authenticate(accessToken: string): Promise<Session> {
    let deviceId: string | undefined;
    try {
      const { payload } = await jwtVerify(accessToken, this.#key, { algorithms: ['HS256'] });
      deviceId = payload.sub;
    } catch {
      throw signedOut();
    }
    if (!deviceId) throw signedOut();
    return this.load(deviceId);
  }

  load(deviceId: string): Promise<Session> {
    return this.#load(this.#pool, deviceId);
  }

  async end(deviceId: string): Promise<void> {
    await this.#pool.query('UPDATE devices SET revoked_at = now() WHERE id = $1 AND revoked_at IS NULL', [deviceId]);
  }

  async #load(db: Queryable, deviceId: string): Promise<Session> {
    const { rows } = await db.query<DeviceRow>(ACTIVE_DEVICE, [deviceId]);
    const row = rows[0];
    if (!row) throw signedOut();
    const roles = { isOwner: row.is_owner, isDoctor: row.is_doctor, isReception: row.is_reception };
    // Someone who has left the staff keeps no staff session.
    if (row.audience === 'staff' && !isStaff(roles)) throw signedOut();
    return {
      deviceId: row.id,
      audience: row.audience,
      user: { id: row.user_id, name: row.name, phone: row.phone, specialty: row.specialty, ...roles },
      termsPending: row.terms_pending,
    };
  }

  async #tokens(deviceId: string, secret: Buffer): Promise<Tokens> {
    const accessToken = await new SignJWT()
      .setProtectedHeader({ alg: 'HS256' })
      .setSubject(deviceId)
      .setIssuedAt()
      .setExpirationTime(`${ACCESS_MINUTES}m`)
      .sign(this.#key);
    return { accessToken, refreshToken: `${deviceId}.${secret.toString('base64url')}` };
  }
}

function sha256(value: Buffer): Buffer {
  return createHash('sha256').update(value).digest();
}

function signedOut(): AppError {
  return new AppError('signed_out', 'Please sign in again.');
}
