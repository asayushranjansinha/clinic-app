// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import { AppError } from '../../common/errors.ts';
import { isExpected } from '../appointments/appointments.repository.ts';
import { operation } from '../operations/operation.ts';
import * as patients from './patients.repository.ts';
import { addPatientInput, updatePatientInput } from './patients.schemas.ts';

export const addPatient = operation({
  permission: 'patients.manage',
  input: addPatientInput,
  async run({ tx, session, audit }, { id, details }) {
    const after = await patients.insertPatient(tx, { id, details, createdBy: session.user.id });
    await audit({ action: 'patient.added', entity: 'patient', entityId: id, after });
    return { id };
  },
});

/** Archiving hides a patient without losing any history, so there is no delete. */
export const updatePatient = operation({
  permission: 'patients.manage',
  input: updatePatientInput,
  async run({ tx, audit }, { id, version, archived, details }) {
    const before = await patients.lockPatient(tx, id);
    if (!before) throw new AppError('not_found', 'We could not find that patient.');
    if (before.version !== version) {
      throw new AppError('conflict', 'Someone else changed this patient. Check the new details, then make your change again.');
    }
    if (archived && !before.archived && (await isExpected(tx, id))) {
      throw new AppError('conflict', 'This patient still has a visit booked. Cancel it first, then remove them.');
    }
    const after = await patients.updatePatient(tx, id, { details, archived });
    const action =
      archived === before.archived ? 'patient.updated' : archived ? 'patient.archived' : 'patient.restored';
    await audit({ action, entity: 'patient', entityId: id, before, after });
    return { version: after.version };
  },
});
