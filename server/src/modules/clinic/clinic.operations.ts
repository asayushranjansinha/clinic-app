// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import { AppError } from '../../common/errors.ts';
import type { Queryable } from '../../db/pool.ts';
import { installSetup, SETUPS } from '../../setups/index.ts';
import { operation } from '../operations/operation.ts';
import * as clinic from './clinic.repository.ts';
import { type ClinicSettings, setSpecialtiesInput, updateClinicInput } from './clinic.schemas.ts';

/** The clinic is a single row without an id of its own, so its log entries share this one. */
const CLINIC_ID = '00000000-0000-0000-0000-000000000000';

export const updateClinic = operation({
  permission: 'settings.manage',
  input: updateClinicInput,
  async run({ tx, audit }, { version, details }) {
    const before = await requireUnchanged(tx, version);
    const after = await clinic.updateDetails(tx, details);
    await audit({ action: 'clinic.updated', entity: 'clinic', entityId: CLINIC_ID, before, after });
    return {};
  },
});

/** A new specialty brings its form and services. One taken away keeps them, in case it returns. */
export const setSpecialties = operation({
  permission: 'settings.manage',
  input: setSpecialtiesInput,
  async run({ tx, audit }, input) {
    const before = await requireUnchanged(tx, input.version);
    const specialties = [...new Set(input.specialties)];
    const doctor = await clinic.findDoctorOutside(tx, specialties);
    if (doctor) {
      throw new AppError('conflict', `${doctor.name} works in a specialty you removed. Change their details first.`);
    }
    for (const key of specialties.filter((one) => !before.specialties.includes(one))) {
      await installSetup(tx, SETUPS[key]!);
    }
    const after = await clinic.updateSpecialties(tx, specialties);
    await audit({ action: 'clinic.specialties_changed', entity: 'clinic', entityId: CLINIC_ID, before, after });
    return {};
  },
});

async function requireUnchanged(tx: Queryable, version: number): Promise<ClinicSettings> {
  const found = await clinic.findClinic(tx);
  if (!found) throw new AppError('not_found', 'This clinic has not been set up yet.');
  if (found.version !== version) {
    throw new AppError('conflict', 'Someone else just changed this. Go back, check it and try again.');
  }
  return found;
}
