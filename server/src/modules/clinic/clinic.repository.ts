// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import type { Queryable } from '../../db/pool.ts';
import type { ClinicDetails, ClinicSettings } from './clinic.schemas.ts';

/** The clinic is a single row without an id of its own, so its log entries share this one. */
export const CLINIC_ID = '00000000-0000-0000-0000-000000000000';

const COLUMNS = 'name, phone, address, specialties, logo_file_id AS "logoId", upi_id AS "upiId", change_notice_hours AS "changeNoticeHours", is_demo AS demo, version';

export async function findClinic(db: Queryable): Promise<ClinicSettings | null> {
  const { rows } = await db.query<ClinicSettings>(`SELECT ${COLUMNS} FROM clinic_settings`);
  return rows[0] ?? null;
}

export async function updateDetails(tx: Queryable, details: ClinicDetails): Promise<ClinicSettings> {
  const { rows } = await tx.query<ClinicSettings>(
    `UPDATE clinic_settings SET name = $1, phone = $2, address = $3, upi_id = $4, change_notice_hours = $5, version = version + 1,
            updated_at = now() RETURNING ${COLUMNS}`,
    [details.name, details.phone, details.address, details.upiId, details.changeNoticeHours],
  );
  return rows[0]!;
}

export async function updateSpecialties(tx: Queryable, specialties: string[]): Promise<ClinicSettings> {
  const { rows } = await tx.query<ClinicSettings>(
    `UPDATE clinic_settings SET specialties = $1, version = version + 1, updated_at = now() RETURNING ${COLUMNS}`,
    [specialties],
  );
  return rows[0]!;
}

/** A doctor in the team whose specialty is not among these. */
export async function findDoctorOutside(tx: Queryable, specialties: string[]): Promise<{ name: string } | null> {
  const { rows } = await tx.query<{ name: string }>(
    'SELECT name FROM users WHERE is_doctor AND active AND specialty <> ALL ($1) ORDER BY name LIMIT 1',
    [specialties],
  );
  return rows[0] ?? null;
}
