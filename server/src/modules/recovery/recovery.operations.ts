// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import { addDays } from '@clinic/shared';
import { AppError } from '../../common/errors.ts';
import { clinicNow } from '../../db/clinic-time.ts';
import { operation } from '../operations/operation.ts';
import { findPatient } from '../patients/patients.repository.ts';
import { insertFollowUp } from './recovery.repository.ts';
import { recordFollowUpInput } from './recovery.schemas.ts';

const LONGEST_SNOOZE_DAYS = 366;

/** Writes down what was done to bring a patient back. The latest entry decides whether they stay on the list. */
export const recordFollowUp = operation({
  permission: 'recovery.view',
  input: recordFollowUpInput,
  async run({ tx, session, at, audit }, input) {
    const patient = await findPatient(tx, input.patientId);
    if (!patient || patient.archived) throw new AppError('not_found', 'This patient is not in the patient list.');
    const { today } = await clinicNow(tx, at);
    const { snoozeUntil } = input;
    if (snoozeUntil && (snoozeUntil <= today || snoozeUntil > addDays(today, LONGEST_SNOOZE_DAYS))) {
      throw new AppError('invalid_input', 'Choose a day after today, within a year.');
    }
    await insertFollowUp(tx, input, { userId: session.user.id, at });
    await audit({
      action: `follow_up.${input.action}`,
      entity: 'patient',
      entityId: input.patientId,
      after: { note: input.note, snoozeUntil },
    });
    return {};
  },
});
