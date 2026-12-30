// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import type { Queryable } from '../../db/pool.ts';
import type { Clinic } from './clinic.schemas.ts';

export async function findClinic(db: Queryable): Promise<Clinic | null> {
  const { rows } = await db.query<Clinic>('SELECT name, phone, address, specialties FROM clinic_settings');
  return rows[0] ?? null;
}
