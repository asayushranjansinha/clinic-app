// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import { isStaff, uuidv7 } from '@clinic/shared';
import { AppError } from '../../common/errors.ts';
import { verifyPassword } from '../../common/passwords.ts';
import type { Pool } from '../../db/pool.ts';
import type { SignedIn } from '../sessions/sessions.schemas.ts';
import type { SessionsService } from '../sessions/sessions.service.ts';
import * as logins from './auth.repository.ts';
import type { LoginInput, LoginReply, VerifyInput } from './auth.schemas.ts';
import { FailedAttempts } from './failed-attempts.ts';
import type { LoginCodesService } from './login-codes.service.ts';

const MAX_WRONG_PASSWORDS = 10;
const BLOCK_MINUTES = 15;

export class AuthService {
  readonly #pool: Pool;
  readonly #sessions: SessionsService;
  readonly #codes: LoginCodesService;
  readonly #failures = new FailedAttempts(MAX_WRONG_PASSWORDS, BLOCK_MINUTES);

  constructor(pool: Pool, sessions: SessionsService, codes: LoginCodesService) {
    this.#pool = pool;
    this.#sessions = sessions;
    this.#codes = codes;
  }

  /** Staff sign in. An owner's correct password sends a code; the app then repeats the call with it. */
  async loginStaff({ phone, password, code, deviceName }: LoginInput, ip: string): Promise<LoginReply> {
    if (this.#failures.isBlocked(phone)) {
      throw new AppError('too_many_requests', `Too many wrong passwords. Try again in ${BLOCK_MINUTES} minutes.`, {
        retryAfterSeconds: BLOCK_MINUTES * 60,
      });
    }
    const login = await logins.findActiveLogin(this.#pool, phone);
    const passwordOk = await verifyPassword(password, login?.passwordHash ?? null);
    if (!login || !passwordOk || !isStaff(login)) {
      this.#failures.record(phone);
      throw new AppError('wrong_credentials', 'Wrong phone number or password.');
    }
    if (login.isOwner) {
      if (!code) return { step: 'code', ...(await this.#codes.request(phone, 'owner', ip)) };
      await this.#codes.consume(phone, 'owner', code);
    }
    this.#failures.clear(phone);
    return { step: 'done', ...(await this.#sessions.start(login.id, 'staff', deviceName)) };
  }

  /** Opens the patient side only, whoever owns the number. The first sign in creates the login. */
  async verifyPatient({ phone, code, deviceName }: VerifyInput): Promise<SignedIn> {
    await this.#codes.consume(phone, 'patient', code);
    await logins.createPatientLogin(this.#pool, uuidv7(), phone);
    const login = await logins.findActiveLogin(this.#pool, phone);
    if (!login) throw new AppError('not_allowed', 'You can no longer sign in here. Please call the clinic.');
    return this.#sessions.start(login.id, 'patient', deviceName);
  }
}
