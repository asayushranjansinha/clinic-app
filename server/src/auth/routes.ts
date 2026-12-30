// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import { isStaff, normalisePhone, uuidv7 } from '@clinic/shared';
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import type { Pool } from '../db.ts';
import { AppError } from '../errors.ts';
import { FailedAttempts } from './attempts.ts';
import type { LoginCodes } from './codes.ts';
import { verifyPassword } from './passwords.ts';
import type { Sessions } from './sessions.ts';

const phone = z.string().transform((value, ctx) => {
  const normalised = normalisePhone(value);
  if (normalised) return normalised;
  ctx.addIssue({ code: 'custom', message: 'Enter a 10-digit Indian mobile number.' });
  return z.NEVER;
});
const code = z.string().regex(/^\d{6}$/, 'Enter the 6-digit code.');
const deviceName = z.string().trim().min(1).max(80);

const loginBody = z.object({ phone, password: z.string().min(1).max(200), code: code.optional(), deviceName });
const codeBody = z.object({ phone });
const verifyBody = z.object({ phone, code, deviceName });
const refreshBody = z.object({ refreshToken: z.string().max(200) });

export interface AuthDeps {
  pool: Pool;
  sessions: Sessions;
  codes: LoginCodes;
}

export function authRoutes(app: FastifyInstance, { pool, sessions, codes }: AuthDeps): void {
  const failures = new FailedAttempts(10, 15);

  /** Staff sign in. An owner's correct password sends a code; the app then repeats the call with it. */
  app.post('/v1/auth/login', async (request) => {
    const body = loginBody.parse(request.body);
    if (failures.isBlocked(body.phone)) {
      throw new AppError('too_many_requests', 'Too many wrong passwords. Try again in 15 minutes.', {
        retryAfterSeconds: 900,
      });
    }
    const { rows } = await pool.query<{
      id: string;
      password_hash: string | null;
      is_owner: boolean;
      is_doctor: boolean;
      is_reception: boolean;
    }>('SELECT id, password_hash, is_owner, is_doctor, is_reception FROM users WHERE phone = $1 AND active', [
      body.phone,
    ]);
    const user = rows[0];
    const passwordOk = await verifyPassword(body.password, user?.password_hash ?? null);
    const staff = user && isStaff({ isOwner: user.is_owner, isDoctor: user.is_doctor, isReception: user.is_reception });
    if (!passwordOk || !staff) {
      failures.record(body.phone);
      throw new AppError('wrong_credentials', 'Wrong phone number or password.');
    }
    if (user.is_owner) {
      if (!body.code) {
        const { resendAfterSeconds } = await codes.request(body.phone, 'owner', request.ip);
        return { step: 'code', resendAfterSeconds };
      }
      await codes.consume(body.phone, 'owner', body.code);
    }
    failures.clear(body.phone);
    return { step: 'done', ...(await sessions.start(user.id, 'staff', body.deviceName)) };
  });

  app.post('/v1/patient-auth/code', async (request) => {
    const body = codeBody.parse(request.body);
    return codes.request(body.phone, 'patient', request.ip);
  });

  /** Opens the patient side only, whoever owns the number. The first sign in creates the login. */
  app.post('/v1/patient-auth/verify', async (request) => {
    const body = verifyBody.parse(request.body);
    await codes.consume(body.phone, 'patient', body.code);
    await pool.query("INSERT INTO users (id, name, phone) VALUES ($1, 'Patient', $2) ON CONFLICT (phone) DO NOTHING", [
      uuidv7(),
      body.phone,
    ]);
    const { rows } = await pool.query<{ id: string }>('SELECT id FROM users WHERE phone = $1 AND active', [body.phone]);
    if (!rows[0]) throw new AppError('not_allowed', 'This login is switched off. Please call the clinic.');
    return sessions.start(rows[0].id, 'patient', body.deviceName);
  });

  app.post('/v1/auth/refresh', async (request) => {
    const body = refreshBody.parse(request.body);
    return sessions.refresh(body.refreshToken);
  });

  app.post('/v1/auth/logout', async (request) => {
    await sessions.end(request.session.deviceId);
    return { ok: true };
  });

  app.get('/v1/auth/session', async (request) => request.session);
}
