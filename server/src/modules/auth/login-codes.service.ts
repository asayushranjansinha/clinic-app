// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import { createHmac, randomInt, timingSafeEqual } from 'node:crypto';
import { uuidv7 } from '@clinic/shared';
import { AppError } from '../../common/errors.ts';
import { lock, Lock, type Pool, type Queryable, transaction } from '../../db/pool.ts';
import * as codes from './login-codes.repository.ts';
import type { CodePurpose, CodeUsage } from './login-codes.repository.ts';

/** Delivers a code. Development prints it; production will use WhatsApp or SMS. */
export type CodeSender = (phone: string, code: string) => Promise<void>;

/** Every code costs money. Clinics can override these in clinic_settings.code_limits. */
const DEFAULT_LIMITS = {
  resendAfterSeconds: [30, 120],
  perPhoneHour: 3,
  perPhoneDay: 5,
  perIpHour: 20,
  perClinicDay: 200,
};
type Limits = typeof DEFAULT_LIMITS;

const VALID_MINUTES = 5;

export interface LoginCodes {
  request(phone: string, purpose: CodePurpose, ip: string): Promise<{ resendAfterSeconds: number }>;
  consume(phone: string, purpose: CodePurpose, code: string): Promise<void>;
  usage(): Promise<{ sent: number; limit: number }>;
  deleteOld(): Promise<void>;
}

export class LoginCodesService implements LoginCodes {
  readonly #pool: Pool;
  readonly #secret: string;
  readonly #send: CodeSender;

  constructor(pool: Pool, secret: string, send: CodeSender) {
    this.#pool = pool;
    this.#secret = secret;
    this.#send = send;
  }

  /**
   * Sends a new code and returns how long until another may be requested. Someone who asks again
   * too soon, perhaps after losing the first reply, is told to use the code already on its way.
   */
  async request(phone: string, purpose: CodePurpose, ip: string): Promise<{ resendAfterSeconds: number }> {
    const code = String(randomInt(1_000_000)).padStart(6, '0');
    const { send, resendAfterSeconds } = await transaction(this.#pool, async (tx) => {
      // Counting and saving under one lock stops parallel taps from passing a limit together.
      await lock(tx, Lock.loginCodes);
      const limits = await findLimits(tx);
      const usage = await codes.countUsage(tx, phone, ip);
      const wait = remainingWait(limits, usage);
      if (wait > 0 && (await codes.hasUsableCode(tx, phone, purpose))) return { send: false, resendAfterSeconds: wait };
      enforce(limits, usage);
      const hash = this.#hash(phone, purpose, code);
      await codes.replaceCode(tx, { id: uuidv7(), phone, purpose, hash, ip, validMinutes: VALID_MINUTES });
      return { send: true, resendAfterSeconds: waitAfter(limits, usage.phoneHour + 1) };
    });
    if (send) await this.#send(phone, code);
    return { resendAfterSeconds };
  }

  /** Uses up a code, or throws. A wrong try is saved even though the sign in fails. */
  async consume(phone: string, purpose: CodePurpose, code: string): Promise<void> {
    const correct = await transaction(this.#pool, async (tx) => {
      const saved = await codes.lockUsableCode(tx, phone, purpose);
      if (!saved) return false;
      const matches = timingSafeEqual(saved.hash, this.#hash(phone, purpose, code));
      await (matches ? codes.markUsed(tx, saved.id) : codes.countWrongTry(tx, saved.id));
      return matches;
    });
    if (!correct) throw new AppError('wrong_code', 'That code is wrong or has expired.');
  }

  /** How much of the clinic's daily allowance is used up. */
  async usage(): Promise<{ sent: number; limit: number }> {
    const [sent, limits] = await Promise.all([codes.countLastDay(this.#pool), findLimits(this.#pool)]);
    return { sent, limit: limits.perClinicDay };
  }

  deleteOld(): Promise<void> {
    return codes.deleteOldCodes(this.#pool);
  }

  // Keyed with the server secret: six digits alone could be guessed from a stolen table.
  #hash(phone: string, purpose: CodePurpose, code: string): Buffer {
    return createHmac('sha256', this.#secret).update(`${purpose}:${phone}:${code}`).digest();
  }
}

async function findLimits(db: Queryable): Promise<Limits> {
  return { ...DEFAULT_LIMITS, ...(await codes.findLimitOverrides(db)) };
}

function waitAfter(limits: Limits, sentThisHour: number): number {
  const waits = limits.resendAfterSeconds;
  return waits[Math.min(sentThisHour, waits.length) - 1] ?? 0;
}

/** Seconds until this phone may ask for another code. */
function remainingWait(limits: Limits, { phoneHour, sinceLast }: CodeUsage): number {
  if (phoneHour === 0 || sinceLast === null) return 0;
  return Math.max(0, waitAfter(limits, phoneHour) - sinceLast);
}

function enforce(limits: Limits, usage: CodeUsage): void {
  if (usage.phoneDay >= limits.perPhoneDay) refuse(usage.phoneDayFreesIn);
  if (usage.phoneHour >= limits.perPhoneHour) refuse(usage.phoneHourFreesIn);
  if (usage.ipHour >= limits.perIpHour) refuse(3600);
  if (usage.clinicDay >= limits.perClinicDay) refuse(null);
  const wait = remainingWait(limits, usage);
  if (wait > 0) refuse(wait);
}

function refuse(retryAfterSeconds: number | null): never {
  throw new AppError('too_many_requests', 'Too many codes requested. Please try later or call the clinic.', {
    retryAfterSeconds,
  });
}
