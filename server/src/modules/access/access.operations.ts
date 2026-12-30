// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import { AppError } from '../../common/errors.ts';
import type { Queryable } from '../../db/pool.ts';
import { operation } from '../operations/operation.ts';
import * as store from './access.repository.ts';
import { accessInput, linkInput } from './access.schemas.ts';

/** Opens a record to the person who added it in the app, after staff checked who they are. */
export const confirmAccess = operation({
  permission: 'patients.manage',
  input: accessInput,
  async run({ tx, session, audit }, { patientId }) {
    const link = await requireWaiting(tx, patientId);
    await store.confirm(tx, { patientId, ...link, by: session.user.id });
    await audit({ action: 'access.confirmed', entity: 'patient', entityId: patientId, after: link });
    return {};
  },
});

/** The person turned out to be a patient the clinic already has, so both records become one. */
export const linkRecord = operation({
  permission: 'patients.manage',
  input: linkInput,
  async run({ tx, session, audit }, { fromId, toId }) {
    if (fromId === toId) throw new AppError('invalid_input', 'Choose another record.');
    const link = await requireWaiting(tx, fromId);
    const target = await store.lockLink(tx, toId);
    if (!target || target.archived) throw new AppError('not_found', 'This patient is not in the patient list.');
    if (target.userId) throw new AppError('conflict', 'Someone else already sees this record in the app. Remove their access first.');
    if (await store.hasCare(tx, fromId)) {
      throw new AppError('conflict', 'This record already has notes or bills, so it cannot be joined with another.');
    }
    if (await store.haveSameVisit(tx, fromId, toId)) {
      throw new AppError('conflict', 'Both records have a visit with the same doctor on the same day. Cancel one first.');
    }
    await store.moveContents(tx, fromId, toId);
    await store.unlink(tx, fromId, { archive: true });
    await store.confirm(tx, { patientId: toId, ...link, by: session.user.id });
    await audit({ action: 'access.linked', entity: 'patient', entityId: toId, before: { fromId }, after: link });
    return { id: toId };
  },
});

export const removeAccess = operation({
  permission: 'patients.manage',
  input: accessInput,
  async run({ tx, audit }, { patientId }) {
    const { userId, relation } = await requireLinked(tx, patientId);
    await store.unlink(tx, patientId, { archive: false });
    await audit({ action: 'access.removed', entity: 'patient', entityId: patientId, before: { userId, relation }, after: null });
    return {};
  },
});

/** For a lost phone. The person signs in again with a new code. */
export const signOutPatient = operation({
  permission: 'patients.manage',
  input: accessInput,
  async run({ tx, audit }, { patientId }) {
    const { userId } = await requireLinked(tx, patientId);
    const phones = await store.revokePatientDevices(tx, userId);
    await audit({ action: 'access.signed_out', entity: 'patient', entityId: patientId, after: { phones } });
    return { phones };
  },
});

async function requireLinked(tx: Queryable, patientId: string): Promise<store.Link & { userId: string }> {
  const link = await store.lockLink(tx, patientId);
  if (!link) throw new AppError('not_found', 'We could not find that patient.');
  const { userId } = link;
  if (!userId) throw new AppError('conflict', 'Nobody sees this record in the app any more.');
  return { ...link, userId };
}

async function requireWaiting(tx: Queryable, patientId: string): Promise<Pick<store.Link, 'relation'> & { userId: string }> {
  const { userId, relation, confirmed } = await requireLinked(tx, patientId);
  if (confirmed) throw new AppError('conflict', 'This was already confirmed.');
  return { userId, relation };
}
