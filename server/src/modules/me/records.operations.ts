// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import { AppError } from '../../common/errors.ts';
import { hasCare, revokePatientDevices, unlink } from '../access/access.repository.ts';
import { cancelRequestsOf, isExpected } from '../appointments/appointments.repository.ts';
import { replaceHistory } from '../clinical/history.operations.ts';
import { lockTreatment, setTreatmentStatus } from '../clinical/treatments.repository.ts';
import { archive } from '../files/files.repository.ts';
import { patientOperation } from '../operations/operation.ts';
import { lockMyUpload } from './my-files.repository.ts';
import { requirePerson } from './people.operations.ts';
import { closeLogin, forgetNumber, listPeople } from './people.repository.ts';
import { acceptEstimateInput, deleteLoginInput, removeMyFileInput, saveMyHistoryInput } from './records.schemas.ts';
import { refuseClinicHistory } from './records.service.ts';

export const saveMyHistory = patientOperation({
  input: saveMyHistoryInput,
  async run(context, { personId, ...history }) {
    const { tx, session } = context;
    await refuseClinicHistory(tx, session.user.id, await requirePerson(tx, session.user.id, personId));
    return replaceHistory(context, { patientId: personId, ...history });
  },
});

/** The patient says yes to a plan and its price, exactly as they read them. */
export const acceptEstimate = patientOperation({
  input: acceptEstimateInput,
  async run({ tx, session: { user }, audit }, { id, version, price }) {
    const before = await lockTreatment(tx, id);
    const person = before && (await requirePerson(tx, user.id, before.patientId));
    if (!before || !person?.confirmed) throw new AppError('not_found', 'We could not find that treatment.');
    if (before.version !== version || before.price !== price || before.status !== 'proposed') {
      throw new AppError('conflict', 'The doctor just changed this plan. Please read it again.');
    }
    const after = await setTreatmentStatus(tx, id, { status: 'active', userId: user.id });
    await audit({ action: 'treatment.accepted', entity: 'patient', entityId: before.patientId, before, after });
    return {};
  },
});

/** Takes back a file added by mistake. After that day a doctor may have relied on it. */
export const removeMyFile = patientOperation({
  input: removeMyFileInput,
  async run({ tx, session: { user }, audit }, { id }) {
    const file = await lockMyUpload(tx, user.id, id);
    if (!file) throw new AppError('not_found', 'We could not find that file.');
    if (!file.addedToday) {
      throw new AppError('conflict', 'A file can be removed only on the day it was added. Please ask the clinic.');
    }
    await archive(tx, id);
    await audit({ action: 'file.removed', entity: 'patient', entityId: file.patientId, before: { id, title: file.title }, after: null });
    return {};
  },
});

/**
 * Ends this login for good. Medical records and visits already agreed stay with the clinic, which has
 * to keep them. People it never met are taken off its list. Someone who also works here keeps the staff side.
 */
export const deleteLogin = patientOperation({
  input: deleteLoginInput,
  async run({ tx, session: { user }, at, audit }) {
    for (const { id, confirmed } of await listPeople(tx, user.id)) {
      const isUnknown = !confirmed && !(await hasCare(tx, id));
      if (isUnknown) await cancelRequestsOf(tx, id, at);
      const leaves = isUnknown && !(await isExpected(tx, id));
      await unlink(tx, id, { archive: leaves });
      if (leaves) await forgetNumber(tx, id);
    }
    await revokePatientDevices(tx, user.id);
    if (!(user.isOwner || user.isDoctor || user.isReception)) await closeLogin(tx, user.id);
    await audit({ action: 'login.deleted', entity: 'user', entityId: user.id, after: null });
    return {};
  },
});
