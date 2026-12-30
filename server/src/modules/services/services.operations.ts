// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import { AppError } from '../../common/errors.ts';
import { violates } from '../../db/violations.ts';
import { findClinic } from '../clinic/clinic.repository.ts';
import { operation } from '../operations/operation.ts';
import * as services from './services.repository.ts';
import { addServiceInput, updateServiceInput } from './services.schemas.ts';

export const addService = operation({
  permission: 'settings.manage',
  input: addServiceInput,
  async run({ tx, session, audit }, { id, specialty, details }) {
    const clinic = await findClinic(tx);
    if (!clinic?.specialties.includes(specialty)) {
      throw new AppError('invalid_input', 'Choose one of the specialties your clinic offers.');
    }
    const after = await withUniqueTitle(services.insertService(tx, { id, specialty, details, createdBy: session.user.id }));
    await audit({ action: 'service.added', entity: 'service', entityId: id, after });
    return { id };
  },
});

/** A new price counts from now on. Bills and treatments keep the price they were made with. */
export const updateService = operation({
  permission: 'settings.manage',
  input: updateServiceInput,
  async run({ tx, audit }, { id, version, active, details }) {
    const before = await services.lockService(tx, id);
    if (!before) throw new AppError('not_found', 'We could not find that service.');
    if (before.version !== version) {
      throw new AppError('conflict', 'Someone else changed this service. Go back, check it and try again.');
    }
    const after = await withUniqueTitle(services.updateService(tx, id, { details, active }));
    const action = active === before.active ? 'service.updated' : active ? 'service.restored' : 'service.archived';
    await audit({ action, entity: 'service', entityId: id, before, after });
    return { version: after.version };
  },
});

async function withUniqueTitle<T>(saving: Promise<T>): Promise<T> {
  try {
    return await saving;
  } catch (error) {
    if (!violates(error, 'services_specialty_title_key')) throw error;
    throw new AppError('conflict', 'This specialty already has a service with that name.');
  }
}
