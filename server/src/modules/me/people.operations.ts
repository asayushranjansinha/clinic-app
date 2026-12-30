// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import { AppError } from '../../common/errors.ts';
import type { Queryable } from '../../db/pool.ts';
import { violates } from '../../db/violations.ts';
import { hasCare, unlink } from '../access/access.repository.ts';
import { isExpected } from '../appointments/appointments.repository.ts';
import { patientOperation } from '../operations/operation.ts';
import { lockPatient } from '../patients/patients.repository.ts';
import { addPersonInput, type Person, removePersonInput, updatePersonInput } from './me.schemas.ts';
import * as people from './people.repository.ts';

/** Plenty for a family, and a limit for anyone filling the clinic's list with made-up names. */
const MAX_PEOPLE = 8;

export const addPerson = patientOperation({
  input: addPersonInput,
  async run({ tx, session: { user }, audit }, person) {
    if ((await people.listPeople(tx, user.id)).length >= MAX_PEOPLE) {
      throw new AppError('conflict', `You can add up to ${MAX_PEOPLE} people. Please call the clinic to add more.`);
    }
    await refuseSecondSelf(() => people.insertPerson(tx, person, { userId: user.id, phone: user.phone }));
    if (person.relation === 'self') await people.nameLogin(tx, user.id, person.details.fullName);
    await audit({ action: 'person.added', entity: 'patient', entityId: person.id, after: person });
    return { id: person.id };
  },
});

/** Once the clinic confirmed someone, their name and age are part of the record, and only staff change them. */
export const updatePerson = patientOperation({
  input: updatePersonInput,
  async run({ tx, session: { user }, audit }, { version, ...person }) {
    const before = await requirePerson(tx, user.id, person.id);
    if (before.version !== version) {
      throw new AppError('conflict', 'These details were just changed. Go back, check them and try again.');
    }
    const { fullName, birthYear, gender } = person.details;
    const isRecordChanged = fullName !== before.fullName || birthYear !== before.birthYear || gender !== before.gender;
    if (before.confirmed && isRecordChanged) {
      throw new AppError('not_allowed', 'The clinic has confirmed these details. Please ask them to make this change.');
    }
    await refuseSecondSelf(() => people.updatePerson(tx, person));
    if (person.relation === 'self') await people.nameLogin(tx, user.id, fullName);
    await audit({ action: 'patient.updated', entity: 'patient', entityId: person.id, before, after: person });
    return {};
  },
});

/** Takes a person out of this login. The clinic keeps whatever it wrote about them. */
export const removePerson = patientOperation({
  input: removePersonInput,
  async run({ tx, session: { user }, audit }, { id }) {
    const before = await requirePerson(tx, user.id, id);
    if (await isExpected(tx, id)) {
      throw new AppError('conflict', `${before.fullName} still has a visit booked. Cancel it first.`);
    }
    // Someone who never came and was never confirmed would only be clutter in the clinic's list.
    const isUnknown = !before.confirmed && !(await hasCare(tx, id));
    await unlink(tx, id, { archive: isUnknown });
    await audit({ action: 'person.removed', entity: 'patient', entityId: id, before, after: null });
    return {};
  },
});

/** Locks the record, so its confirmation cannot change halfway through. */
export async function requirePerson(tx: Queryable, userId: string, id: string): Promise<Person> {
  await lockPatient(tx, id);
  const person = await people.findPerson(tx, userId, id);
  if (!person) throw new AppError('not_found', 'We could not find this person among yours.');
  return person;
}

async function refuseSecondSelf(save: () => Promise<void>): Promise<void> {
  try {
    await save();
  } catch (error) {
    if (violates(error, 'patients_one_self')) throw new AppError('conflict', 'You have already added yourself.');
    throw error;
  }
}
