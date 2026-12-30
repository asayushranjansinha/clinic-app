// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import { createHmac, randomInt, timingSafeEqual } from 'node:crypto';
import { uuidv7 } from '@clinic/shared';
import { lock, Lock, type Pool, type Queryable, transaction } from '../db.ts';
import { AppError } from '../errors.ts';

export type CodePurpose = 'patient' | 'owner';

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
const VALID_MINUTES = 5;
const MAX_ATTEMPTS = 5;

const USABLE = `used_at IS NULL AND expires_at > now() AND attempts < ${MAX_ATTEMPTS}`;

type Limits = typeof DEFAULT_LIMITS;

interface Usage {
  phoneHour: number;
  phoneDay: number;
  ipHour: number;
  clinicDay: number;
  sinceLast: number | null;
  phoneHourFreesIn: number | null;
  phoneDayFreesIn: number | null;
}

export class LoginCodes {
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
      const limits = await readLimits(tx);
      const usage = await readUsage(tx, phone, ip);
      const wait = remainingWait(limits, usage);
      if (wait > 0 && (await hasUsableCode(tx, phone, purpose))) return { send: false, resendAfterSeconds: wait };
      enforce(limits, usage);
      // A new code cancels the old one.
      await tx.query(
        'UPDATE login_codes SET expires_at = now() WHERE phone = $1 AND purpose = $2 AND used_at IS NULL AND expires_at > now()',
        [phone, purpose],
      );
      await tx.query(
        `INSERT INTO login_codes (id, phone, purpose, code_hash, ip, expires_at)
         VALUES ($1, $2, $3, $4, $5, now() + make_interval(mins => $6))`,
        [uuidv7(), phone, purpose, this.#hash(phone, purpose, code), ip, VALID_MINUTES],
      );
      return { send: true, resendAfterSeconds: waitAfter(limits, usage.phoneHour + 1) };
    });
    if (send) await this.#send(phone, code);
    return { resendAfterSeconds };
  }

  /** Uses up a code, or throws. A wrong try is saved even though the sign in fails. */
  async consume(phone: string, purpose: CodePurpose, code: string): Promise<void> {
    const correct = await transaction(this.#pool, async (tx) => {
      const { rows } = await tx.query<{ id: string; code_hash: Buffer }>(
        `SELECT id, code_hash FROM login_codes
         WHERE phone = $1 AND purpose = $2 AND ${USABLE}
         ORDER BY created_at DESC LIMIT 1 FOR UPDATE`,
        [phone, purpose],
      );
      const row = rows[0];
      if (!row) return false;
      const matches = timingSafeEqual(row.code_hash, this.#hash(phone, purpose, code));
      await tx.query(
        matches
          ? 'UPDATE login_codes SET used_at = now() WHERE id = $1'
          : 'UPDATE login_codes SET attempts = attempts + 1 WHERE id = $1',
        [row.id],
      );
      return matches;
    });
    if (!correct) throw new AppError('wrong_code', 'That code is wrong or has expired.');
  }

  /** Old codes only matter for counting, which never looks back more than a day. */
  async deleteOld(): Promise<void> {
    await this.#pool.query("DELETE FROM login_codes WHERE created_at < now() - interval '7 days'");
  }

  // Keyed with the server secret: six digits alone could be guessed from a stolen table.
  #hash(phone: string, purpose: CodePurpose, code: string): Buffer {
    return createHmac('sha256', this.#secret).update(`${purpose}:${phone}:${code}`).digest();
  }
}

async function readLimits(tx: Queryable): Promise<Limits> {
  const { rows } = await tx.query<{ code_limits: Partial<Limits> }>('SELECT code_limits FROM clinic_settings');
  return { ...DEFAULT_LIMITS, ...rows[0]?.code_limits };
}

async function readUsage(tx: Queryable, phone: string, ip: string): Promise<Usage> {
  const { rows } = await tx.query<Usage>(
    `SELECT
       count(*) FILTER (WHERE phone = $1 AND recent)::int AS "phoneHour",
       count(*) FILTER (WHERE phone = $1)::int            AS "phoneDay",
       count(*) FILTER (WHERE ip = $2 AND recent)::int    AS "ipHour",
       count(*)::int                                      AS "clinicDay",
       extract(epoch FROM now() - max(created_at) FILTER (WHERE phone = $1))::int AS "sinceLast",
       extract(epoch FROM min(created_at) FILTER (WHERE phone = $1 AND recent) + interval '1 hour' - now())::int AS "phoneHourFreesIn",
       extract(epoch FROM min(created_at) FILTER (WHERE phone = $1) + interval '1 day' - now())::int AS "phoneDayFreesIn"
     FROM (SELECT phone, ip, created_at, created_at > now() - interval '1 hour' AS recent
           FROM login_codes WHERE created_at > now() - interval '1 day') codes`,
    [phone, ip],
  );
  return rows[0]!;
}

function waitAfter(limits: Limits, sentThisHour: number): number {
  const waits = limits.resendAfterSeconds;
  return waits[Math.min(sentThisHour, waits.length) - 1] ?? 0;
}

/** Seconds until this phone may ask for another code. */
function remainingWait(limits: Limits, { phoneHour, sinceLast }: Usage): number {
  if (phoneHour === 0 || sinceLast === null) return 0;
  return Math.max(0, waitAfter(limits, phoneHour) - sinceLast);
}

async function hasUsableCode(tx: Queryable, phone: string, purpose: CodePurpose): Promise<boolean> {
  const { rowCount } = await tx.query(
    `SELECT 1 FROM login_codes WHERE phone = $1 AND purpose = $2 AND ${USABLE} LIMIT 1`,
    [phone, purpose],
  );
  return Boolean(rowCount);
}

function enforce(limits: Limits, usage: Usage): void {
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
