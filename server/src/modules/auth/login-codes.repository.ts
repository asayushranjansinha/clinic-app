// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import type { Queryable } from '../../db/pool.ts';

export type CodePurpose = 'patient' | 'owner';

const MAX_ATTEMPTS = 5;
const USABLE = `used_at IS NULL AND expires_at > now() AND attempts < ${MAX_ATTEMPTS}`;

/** How many codes were sent lately, and when the counts for this phone drop. */
export interface CodeUsage {
  phoneHour: number;
  phoneDay: number;
  ipHour: number;
  clinicDay: number;
  sinceLast: number | null;
  phoneHourFreesIn: number | null;
  phoneDayFreesIn: number | null;
}

/** The limits this clinic changed from the defaults. */
export async function findLimitOverrides(db: Queryable): Promise<object> {
  const { rows } = await db.query<{ code_limits: object }>('SELECT code_limits FROM clinic_settings');
  return rows[0]?.code_limits ?? {};
}

export async function countUsage(db: Queryable, phone: string, ip: string): Promise<CodeUsage> {
  const { rows } = await db.query<CodeUsage>(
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

export async function hasUsableCode(db: Queryable, phone: string, purpose: CodePurpose): Promise<boolean> {
  const { rowCount } = await db.query(
    `SELECT 1 FROM login_codes WHERE phone = $1 AND purpose = $2 AND ${USABLE} LIMIT 1`,
    [phone, purpose],
  );
  return Boolean(rowCount);
}

interface NewCode {
  id: string;
  phone: string;
  purpose: CodePurpose;
  hash: Buffer;
  ip: string;
  validMinutes: number;
}

/** Saves a new code and cancels the one before it. */
export async function replaceCode(tx: Queryable, code: NewCode): Promise<void> {
  await tx.query(
    'UPDATE login_codes SET expires_at = now() WHERE phone = $1 AND purpose = $2 AND used_at IS NULL AND expires_at > now()',
    [code.phone, code.purpose],
  );
  await tx.query(
    `INSERT INTO login_codes (id, phone, purpose, code_hash, ip, expires_at)
     VALUES ($1, $2, $3, $4, $5, now() + make_interval(mins => $6))`,
    [code.id, code.phone, code.purpose, code.hash, code.ip, code.validMinutes],
  );
}

export async function lockUsableCode(
  tx: Queryable,
  phone: string,
  purpose: CodePurpose,
): Promise<{ id: string; hash: Buffer } | null> {
  const { rows } = await tx.query<{ id: string; hash: Buffer }>(
    `SELECT id, code_hash AS hash FROM login_codes
     WHERE phone = $1 AND purpose = $2 AND ${USABLE}
     ORDER BY created_at DESC LIMIT 1 FOR UPDATE`,
    [phone, purpose],
  );
  return rows[0] ?? null;
}

export async function markUsed(tx: Queryable, id: string): Promise<void> {
  await tx.query('UPDATE login_codes SET used_at = now() WHERE id = $1', [id]);
}

export async function countWrongTry(tx: Queryable, id: string): Promise<void> {
  await tx.query('UPDATE login_codes SET attempts = attempts + 1 WHERE id = $1', [id]);
}

/** Codes sent by the whole clinic in the last day. */
export async function countLastDay(db: Queryable): Promise<number> {
  const { rows } = await db.query<{ count: number }>(
    "SELECT count(*) FROM login_codes WHERE created_at > now() - interval '1 day'",
  );
  return rows[0]!.count;
}

/** Old codes only matter for counting, which never looks back more than a day. */
export async function deleteOldCodes(db: Queryable): Promise<void> {
  await db.query("DELETE FROM login_codes WHERE created_at < now() - interval '7 days'");
}
