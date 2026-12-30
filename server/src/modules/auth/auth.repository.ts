// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import type { Roles } from '@clinic/shared';
import type { Queryable } from '../../db/pool.ts';

export interface Login extends Roles {
  id: string;
  passwordHash: string | null;
}

export async function findActiveLogin(db: Queryable, phone: string): Promise<Login | null> {
  const { rows } = await db.query<Login>(
    `SELECT id, password_hash AS "passwordHash", is_owner AS "isOwner", is_doctor AS "isDoctor",
            is_reception AS "isReception"
     FROM users WHERE phone = $1 AND active`,
    [phone],
  );
  return rows[0] ?? null;
}

/** Does nothing if the number already has a login. */
export async function createPatientLogin(db: Queryable, id: string, phone: string): Promise<void> {
  await db.query("INSERT INTO users (id, name, phone) VALUES ($1, 'Patient', $2) ON CONFLICT (phone) DO NOTHING", [
    id,
    phone,
  ]);
}
