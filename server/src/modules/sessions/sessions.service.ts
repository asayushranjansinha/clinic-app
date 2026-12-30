// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import { isStaff, uuidv7 } from '@clinic/shared';
import { jwtVerify, SignJWT } from 'jose';
import { AppError } from '../../common/errors.ts';
import { type Pool, type Queryable, transaction } from '../../db/pool.ts';
import * as sessions from './sessions.repository.ts';
import type { Audience, Session, SignedIn, Tokens } from './sessions.schemas.ts';

const ACCESS_MINUTES = 15;
const REFRESH_DAYS: Record<Audience, number> = { staff: 30, patient: 180 };
/** How long the previous refresh token still works, for replies lost on a bad network. */
const ROTATION_GRACE_SECONDS = 60;

export class SessionsService {
  readonly #pool: Pool;
  readonly #key: Uint8Array;

  constructor(pool: Pool, secret: string) {
    this.#pool = pool;
    this.#key = new TextEncoder().encode(secret);
  }

  async start(userId: string, audience: Audience, deviceName: string): Promise<SignedIn> {
    const deviceId = uuidv7();
    const secret = randomBytes(32);
    await transaction(this.#pool, (tx) =>
      sessions.insertDevice(tx, {
        id: deviceId,
        userId,
        audience,
        name: deviceName,
        tokenHash: sha256(secret),
        validDays: REFRESH_DAYS[audience],
      }),
    );
    return { session: await this.load(deviceId), tokens: await this.#tokens(deviceId, secret) };
  }

  /**
   * Swaps a refresh token for a new pair. An old token seen after the grace period
   * means a copy exists, so the whole session ends.
   */
  async refresh(refreshToken: string): Promise<SignedIn> {
    const [deviceId = '', encoded = ''] = refreshToken.split('.');
    if (!/^[0-9a-f-]{36}$/.test(deviceId)) throw signedOut();
    const presented = sha256(Buffer.from(encoded, 'base64url'));
    const secret = randomBytes(32);

    const session = await transaction(this.#pool, async (tx) => {
      const hashes = await sessions.lockTokenHashes(tx, deviceId, ROTATION_GRACE_SECONDS);
      if (!hashes) return null;
      const isCurrent = timingSafeEqual(hashes.current, presented);
      const isPrevious = hashes.previous !== null && timingSafeEqual(hashes.previous, presented);
      if (!isCurrent && !(isPrevious && hashes.inGrace)) {
        if (isPrevious) await sessions.revokeDevice(tx, deviceId);
        // Returned, not thrown, so that signing the phone out is saved.
        return null;
      }
      const loaded = await this.load(deviceId, tx);
      await sessions.rotateToken(tx, deviceId, {
        previous: presented,
        next: sha256(secret),
        validDays: REFRESH_DAYS[loaded.audience],
      });
      return loaded;
    });
    if (!session) throw signedOut();
    return { session, tokens: await this.#tokens(deviceId, secret) };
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

  async load(deviceId: string, db: Queryable = this.#pool): Promise<Session> {
    const session = await sessions.findActiveSession(db, deviceId);
    // Someone who has left the staff keeps no staff session.
    if (!session || (session.audience === 'staff' && !isStaff(session.user))) throw signedOut();
    return session;
  }

  async end(deviceId: string): Promise<void> {
    await sessions.revokeDevice(this.#pool, deviceId);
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
