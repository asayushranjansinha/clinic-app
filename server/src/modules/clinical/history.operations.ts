// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import { findWrongAnswer } from '@clinic/shared';
import { AppError } from '../../common/errors.ts';
import { operation, type OperationContext } from '../operations/operation.ts';
import { findPatient, lockPatient } from '../patients/patients.repository.ts';
import * as store from './history.repository.ts';
import { type SaveHistoryInput, saveHistoryInput } from './history.schemas.ts';

const MAX_ALLERGIES = 20;

/** For a doctor who asks the questions during the visit. */
export const saveHistory = operation({
  permission: 'clinical.write',
  input: saveHistoryInput,
  async run(context, input) {
    const patient = await findPatient(context.tx, input.patientId);
    if (!patient) throw new AppError('not_found', 'We could not find that patient.');
    return replaceHistory(context, input);
  },
});

/** Saves the answers for whoever filled them in. The caller has checked that they may. */
export async function replaceHistory(
  { tx, session, at, audit }: OperationContext,
  { patientId, version, answers, newAllergies }: SaveHistoryInput,
): Promise<object> {
  await lockPatient(tx, patientId);
  const before = (await store.findHistory(tx, patientId))!;
  if (before.version !== version) {
    throw new AppError('conflict', 'These details were just changed. Go back, check them and try again.');
  }
  const wrong = findWrongAnswer(before.fields, answers);
  if (wrong) throw new AppError('invalid_input', `Please check the answer to "${wrong}".`);

  const known = new Set(before.allergies.map((allergy) => allergy.toLowerCase()));
  const added = newAllergies.filter((allergy) => {
    const isNew = !known.has(allergy.toLowerCase());
    known.add(allergy.toLowerCase());
    return isNew;
  });
  if (before.allergies.length + added.length > MAX_ALLERGIES) {
    throw new AppError('invalid_input', `Up to ${MAX_ALLERGIES} allergies can be listed.`);
  }
  await store.writeHistory(tx, { patientId, answers, newAllergies: added, by: session.user.id, at });
  await audit({
    action: 'history.saved',
    entity: 'patient',
    entityId: patientId,
    before: { answers: before.answers, allergies: before.allergies },
    after: { answers, allergies: [...before.allergies, ...added] },
  });
  return { version: version + 1 };
}
