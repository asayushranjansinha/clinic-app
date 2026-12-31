// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import { SPECIALTIES, uuidv7 } from '@clinic/shared';
import { z } from 'zod';
import { hashPassword } from '../common/passwords.ts';
import { phoneSchema } from '../common/schemas.ts';
import { type Pool, transaction } from '../db/pool.ts';
import { installSetup, SETUPS } from './index.ts';

const name = z.string().trim().min(1).max(100);

/** The least a clinic needs before anyone can use it. Everything else is added in the app. */
const newClinicSchema = z.object({
  CLINIC_NAME: name,
  CLINIC_PHONE: phoneSchema,
  OWNER_NAME: name,
  OWNER_PHONE: phoneSchema,
  OWNER_PASSWORD: z.string().min(10, 'Use at least 10 characters.').max(200),
});

/**
 * Creates the clinic and its owner in an empty database, with no other people in it.
 * Safe to run at every start: a clinic that exists is left exactly as it is.
 */
export async function openClinic(pool: Pool, env: NodeJS.ProcessEnv, isDemo: boolean): Promise<'opened' | 'exists'> {
  const { rowCount } = await pool.query('SELECT 1 FROM clinic_settings');
  if (rowCount) return 'exists';

  const parsed = newClinicSchema.safeParse(env);
  if (!parsed.success) throw new Error(`A new clinic needs these settings:\n${z.prettifyError(parsed.error)}`);
  const clinic = parsed.data;
  const passwordHash = await hashPassword(clinic.OWNER_PASSWORD);

  return transaction(pool, async (tx) => {
    const created = await tx.query(
      `INSERT INTO clinic_settings (name, phone, specialties, is_demo) VALUES ($1, $2, $3, $4)
       ON CONFLICT (id) DO NOTHING`,
      [clinic.CLINIC_NAME, clinic.CLINIC_PHONE, Object.keys(SPECIALTIES), isDemo],
    );
    // Another copy of the server, starting at the same moment, was faster.
    if (!created.rowCount) return 'exists';
    for (const setup of Object.values(SETUPS)) await installSetup(tx, setup);
    await tx.query('INSERT INTO users (id, name, phone, password_hash, is_owner) VALUES ($1, $2, $3, $4, true)', [
      uuidv7(),
      clinic.OWNER_NAME,
      clinic.OWNER_PHONE,
      passwordHash,
    ]);
    return 'opened';
  });
}
