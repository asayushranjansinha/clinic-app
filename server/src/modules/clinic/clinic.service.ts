// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import { AppError } from '../../common/errors.ts';
import type { Pool } from '../../db/pool.ts';
import { findClinic } from './clinic.repository.ts';
import type { ClinicSettings } from './clinic.schemas.ts';

export async function getClinic(db: Pool): Promise<ClinicSettings> {
  const clinic = await findClinic(db);
  if (!clinic) throw new AppError('not_found', 'This clinic has not been set up yet.');
  return clinic;
}
