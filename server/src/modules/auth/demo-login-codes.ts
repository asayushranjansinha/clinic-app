// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import { createHash, timingSafeEqual } from 'node:crypto';
import { AppError } from '../../common/errors.ts';
import { FailedAttempts } from './failed-attempts.ts';
import type { CodePurpose } from './login-codes.repository.ts';
import type { LoginCodes } from './login-codes.service.ts';

const MAX_WRONG_CODES = 10;
const BLOCK_MINUTES = 15;

/** One fixed code for every number, so visitors can try the app without a message being sent. */
export class DemoLoginCodes implements LoginCodes {
  readonly #code: string;
  readonly #failures = new FailedAttempts(MAX_WRONG_CODES, BLOCK_MINUTES);

  constructor(code: string) {
    this.#code = code;
  }

  async request(): Promise<{ resendAfterSeconds: number }> {
    return { resendAfterSeconds: 0 };
  }

  async consume(phone: string, _purpose: CodePurpose, code: string): Promise<void> {
    if (this.#failures.isBlocked(phone)) {
      throw new AppError('too_many_requests', `Too many wrong codes. Try again in ${BLOCK_MINUTES} minutes.`, {
        retryAfterSeconds: BLOCK_MINUTES * 60,
      });
    }
    if (!timingSafeEqual(digest(code), digest(this.#code))) {
      this.#failures.record(phone);
      throw new AppError('wrong_code', 'That is not the demo code.');
    }
    this.#failures.clear(phone);
  }

  async usage(): Promise<{ sent: number; limit: number }> {
    return { sent: 0, limit: 0 };
  }

  async deleteOld(): Promise<void> {}
}

const digest = (text: string) => createHash('sha256').update(text).digest();
