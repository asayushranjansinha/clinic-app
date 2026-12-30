// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import type { Queryable } from '../../db/pool.ts';
import type { StaffMember, StaffProfile } from './staff.schemas.ts';

/** The staff fields worth keeping in the log. The password hash is never among them. */
const PUBLIC_COLUMNS =
  'id, name, phone, is_owner, is_doctor, is_reception, specialty, registration_no, active, version';

/** One staff row as stored, which is also how the log records it. */
export interface StaffRow {
  id: string;
  is_owner: boolean;
  active: boolean;
  version: number;
}

export async function listStaff(db: Queryable): Promise<StaffMember[]> {
  const { rows } = await db.query<StaffMember>(
    `SELECT u.id, u.name, u.phone, u.is_owner AS "isOwner", u.is_doctor AS "isDoctor",
            u.is_reception AS "isReception", u.specialty, u.registration_no AS "registrationNo",
            u.active, u.version,
            coalesce(json_agg(json_build_object('id', d.id, 'name', d.name, 'lastSeenAt', d.last_seen_at)
                     ORDER BY d.last_seen_at DESC) FILTER (WHERE d.id IS NOT NULL), '[]') AS devices
     FROM users u
     LEFT JOIN devices d ON d.user_id = u.id AND d.audience = 'staff'
                        AND d.revoked_at IS NULL AND d.expires_at > now()
     WHERE u.is_owner OR u.is_doctor OR u.is_reception
     GROUP BY u.id ORDER BY u.active DESC, u.name`,
  );
  return rows;
}

interface NewStaff {
  id: string;
  phone: string;
  passwordHash: string;
  profile: StaffProfile;
  createdBy: string;
}

/**
 * Adds a staff member. A patient who joins the staff keeps their one login and gains a
 * password and roles. Returns null if the number already belongs to someone on the staff.
 */
export async function insertStaff(tx: Queryable, staff: NewStaff): Promise<StaffRow | null> {
  const { profile } = staff;
  const { rows } = await tx.query<StaffRow>(
    `INSERT INTO users (id, name, phone, password_hash, is_owner, is_doctor, is_reception, specialty, registration_no, created_by)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
     ON CONFLICT (phone) DO UPDATE SET
       name = excluded.name, password_hash = excluded.password_hash, is_owner = excluded.is_owner,
       is_doctor = excluded.is_doctor, is_reception = excluded.is_reception, specialty = excluded.specialty,
       registration_no = excluded.registration_no, active = true, version = users.version + 1, updated_at = now()
       WHERE NOT (users.is_owner OR users.is_doctor OR users.is_reception)
     RETURNING ${PUBLIC_COLUMNS}`,
    [
      staff.id,
      profile.name,
      staff.phone,
      staff.passwordHash,
      profile.isOwner,
      profile.isDoctor,
      profile.isReception,
      profile.specialty,
      profile.registrationNo,
      staff.createdBy,
    ],
  );
  return rows[0] ?? null;
}

export async function lockStaff(tx: Queryable, id: string): Promise<StaffRow | null> {
  const { rows } = await tx.query<StaffRow>(
    `SELECT ${PUBLIC_COLUMNS} FROM users WHERE id = $1 AND (is_owner OR is_doctor OR is_reception) FOR UPDATE`,
    [id],
  );
  return rows[0] ?? null;
}

export async function updateStaff(
  tx: Queryable,
  id: string,
  { profile, active }: { profile: StaffProfile; active: boolean },
): Promise<StaffRow> {
  const { rows } = await tx.query<StaffRow>(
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
  return rows[0]!;
}

export async function setPassword(tx: Queryable, id: string, passwordHash: string): Promise<void> {
  await tx.query('UPDATE users SET password_hash = $2, updated_at = now() WHERE id = $1', [id, passwordHash]);
}

export async function hasActiveOwner(tx: Queryable): Promise<boolean> {
  const { rowCount } = await tx.query('SELECT 1 FROM users WHERE is_owner AND active LIMIT 1');
  return Boolean(rowCount);
}
