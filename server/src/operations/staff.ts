// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import { isStaff, normalisePhone } from '@clinic/shared';
import { z } from 'zod';
import { hashPassword } from '../auth/passwords.ts';
import type { Queryable } from '../db.ts';
import { AppError } from '../errors.ts';
import { operation } from './operation.ts';

const password = z.string().min(10, 'Use at least 10 characters.').max(200);

const profile = z
  .object({
    name: z.string().trim().min(1).max(100),
    isOwner: z.boolean(),
    isDoctor: z.boolean(),
    isReception: z.boolean(),
    specialty: z.string().trim().min(1).nullable().default(null),
    registrationNo: z.string().trim().min(1).nullable().default(null),
  })
  .refine(isStaff, 'Choose at least one role.')
  .refine((s) => !s.isDoctor || (s.specialty && s.registrationNo), 'A doctor needs a specialty and registration number.');

/** The staff fields worth keeping in the log. The password hash is never among them. */
const PUBLIC_COLUMNS =
  'id, name, phone, is_owner, is_doctor, is_reception, specialty, registration_no, active, version';

interface StaffRow {
  id: string;
  is_owner: boolean;
  active: boolean;
  version: number;
}

export const addStaff = operation({
  permission: 'staff.manage',
  input: z.object({ id: z.uuid(), phone: z.string(), password, profile }),
  async run({ tx, session, audit }, { id, password, profile, ...input }) {
    const phone = normalisePhone(input.phone);
    if (!phone) throw new AppError('invalid_input', 'Enter a 10-digit Indian mobile number.');

    // A patient who joins the staff keeps their one login and gains a password and roles.
    const { rows } = await tx.query(
      `INSERT INTO users (id, name, phone, password_hash, is_owner, is_doctor, is_reception, specialty, registration_no, created_by)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
       ON CONFLICT (phone) DO UPDATE SET
         name = excluded.name, password_hash = excluded.password_hash, is_owner = excluded.is_owner,
         is_doctor = excluded.is_doctor, is_reception = excluded.is_reception, specialty = excluded.specialty,
         registration_no = excluded.registration_no, active = true, version = users.version + 1, updated_at = now()
         WHERE NOT (users.is_owner OR users.is_doctor OR users.is_reception)
       RETURNING ${PUBLIC_COLUMNS}`,
      [
        id,
        profile.name,
        phone,
        await hashPassword(password),
        profile.isOwner,
        profile.isDoctor,
        profile.isReception,
        profile.specialty,
        profile.registrationNo,
        session.user.id,
      ],
    );
    if (!rows[0]) throw new AppError('conflict', 'Someone on the staff already uses this phone number.');
    await audit({ action: 'staff.added', entity: 'user', entityId: rows[0].id, after: rows[0] });
    return { id: rows[0].id };
  },
});

export const updateStaff = operation({
  permission: 'staff.manage',
  input: z.object({ id: z.uuid(), version: z.int(), active: z.boolean(), profile }),
  async run({ tx, audit }, { id, version, active, profile }) {
    const before = await lockStaff(tx, id);
    if (before.version !== version) {
      throw new AppError('conflict', 'Someone else changed this person. Check the new details and try again.');
    }
    const { rows } = await tx.query(
      `UPDATE users SET name = $2, is_owner = $3, is_doctor = $4, is_reception = $5, specialty = $6,
              registration_no = $7, active = $8, version = version + 1, updated_at = now()
       WHERE id = $1 RETURNING ${PUBLIC_COLUMNS}`,
      [
        id,
        profile.name,
        profile.isOwner,
        profile.isDoctor,
        profile.isReception,
        profile.specialty,
        profile.registrationNo,
        active,
      ],
    );
    await requireAnOwner(tx);
    if (!active) await signOutEverywhere(tx, id);
    const action = active === before.active ? 'staff.updated' : active ? 'staff.switched_on' : 'staff.switched_off';
    await audit({ action, entity: 'user', entityId: id, before, after: rows[0] });
    return { version: rows[0].version };
  },
});

export const resetStaffPassword = operation({
  permission: 'staff.manage',
  input: z.object({ id: z.uuid(), password }),
  async run({ tx, audit }, { id, password }) {
    await lockStaff(tx, id);
    await tx.query('UPDATE users SET password_hash = $2, updated_at = now() WHERE id = $1', [
      id,
      await hashPassword(password),
    ]);
    // Whoever knew the old password must not stay signed in.
    await signOutEverywhere(tx, id);
    await audit({ action: 'staff.password_reset', entity: 'user', entityId: id });
    return {};
  },
});

export const signOutDevice = operation({
  permission: 'staff.manage',
  input: z.object({ deviceId: z.uuid() }),
  async run({ tx, audit }, { deviceId }) {
    const { rowCount } = await tx.query(
      'UPDATE devices SET revoked_at = now() WHERE id = $1 AND revoked_at IS NULL',
      [deviceId],
    );
    if (!rowCount) throw new AppError('not_found', 'That phone is already signed out.');
    await audit({ action: 'device.signed_out', entity: 'device', entityId: deviceId });
    return {};
  },
});

async function lockStaff(tx: Queryable, id: string): Promise<StaffRow> {
  const { rows } = await tx.query<StaffRow>(
    `SELECT ${PUBLIC_COLUMNS} FROM users WHERE id = $1 AND (is_owner OR is_doctor OR is_reception) FOR UPDATE`,
    [id],
  );
  if (!rows[0]) throw new AppError('not_found', 'That staff member does not exist.');
  return rows[0];
}

/** Without an active owner, nobody could ever manage staff again. */
async function requireAnOwner(tx: Queryable): Promise<void> {
  const { rowCount } = await tx.query('SELECT 1 FROM users WHERE is_owner AND active LIMIT 1');
  if (!rowCount) throw new AppError('conflict', 'The clinic must keep at least one active owner.');
}

async function signOutEverywhere(tx: Queryable, userId: string): Promise<void> {
  await tx.query('UPDATE devices SET revoked_at = now() WHERE user_id = $1 AND revoked_at IS NULL', [userId]);
}
