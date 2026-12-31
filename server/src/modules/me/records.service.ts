// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import { AppError } from '../../common/errors.ts';
import type { Pool, Queryable } from '../../db/pool.ts';
import { hasCare } from '../access/access.repository.ts';
import { getAccount } from '../billing/billing.service.ts';
import { findClinic } from '../clinic/clinic.repository.ts';
import { getRecord } from '../clinical/clinical.service.ts';
import { findHistory } from '../clinical/history.repository.ts';
import type { StoredFile } from '../files/files.repository.ts';
import type { NewFileFields } from '../files/files.schemas.ts';
import { type FileDeps, storeFile } from '../files/files.service.ts';
import type { Upload } from '../files/upload.ts';
import type { Session } from '../sessions/sessions.schemas.ts';
import type { Person } from './me.schemas.ts';
import * as files from './my-files.repository.ts';
import { requirePerson } from './people.operations.ts';
import { findPerson } from './people.repository.ts';
import type { MyAccount, MyFile, MyHistory, MyRecord } from './records.schemas.ts';

/** Enough for old papers, and a limit for a login the clinic does not know yet. */
const MAX_UPLOADS = { confirmed: 60, unconfirmed: 10 };

/** What the clinic wrote, without anything meant only for doctors. */
export async function getMyRecord(db: Pool, userId: string, personId: string): Promise<MyRecord> {
  await requireConfirmed(db, userId, personId);
  const [{ today, visits, treatments, prescriptions }, history] = await Promise.all([
    getRecord(db, personId),
    findHistory(db, personId),
  ]);
  return {
    today,
    visits: visits
      .filter(({ finished }) => finished)
      .map(({ id, date, doctor, returnBy, work, shared, patientSummary, readings }) => ({
        id,
        date,
        doctor,
        returnBy,
        work,
        patientSummary: shared ? patientSummary : null,
        readings: shared ? readings : [],
      })),
    // One that was turned down before it began is not part of anyone's care.
    treatments: treatments.filter(({ status, startedOn }) => status !== 'stopped' || startedOn !== null),
    prescriptions: prescriptions.filter(({ items }) => items.length > 0),
    allergies: history!.allergies,
  };
}

export async function getMyAccount(
  db: Pool,
  userId: string,
  personId: string,
  { paysOnline }: { paysOnline: boolean },
): Promise<MyAccount> {
  await requireConfirmed(db, userId, personId);
  const [{ today, due, advance, bills, receipts }, clinic] = await Promise.all([
    getAccount(db, personId),
    findClinic(db),
  ]);
  return {
    today,
    due,
    advance,
    bills: bills.filter(({ cancelled }) => !cancelled),
    receipts: receipts.filter(({ cancelReason }) => cancelReason === null),
    upiId: clinic?.upiId ?? null,
    paysOnline,
  };
}

export async function getMyHistory(db: Pool, userId: string, personId: string): Promise<MyHistory> {
  const person = await requireMine(db, userId, personId);
  await refuseClinicHistory(db, userId, person);
  const { saved, ...history } = (await findHistory(db, personId))!;
  return { ...history, savedOn: saved?.on ?? null };
}

/** Until a person is confirmed, their history opens only while everything in it came from this login. */
export async function refuseClinicHistory(db: Queryable, userId: string, { id, confirmed }: Person): Promise<void> {
  if (confirmed) return;
  const { saved } = (await findHistory(db, id))!;
  if ((saved && saved.id !== userId) || (await hasCare(db, id))) throw notConfirmed();
}

export async function getMyFiles(db: Pool, userId: string, personId: string): Promise<MyFile[]> {
  await requireMine(db, userId, personId);
  return files.listMyFiles(db, userId, personId);
}

export async function getMyFile(db: Pool, userId: string, id: string): Promise<StoredFile> {
  const file = await files.findMyFile(db, userId, id);
  if (!file) throw new AppError('not_found', 'We could not find that file.');
  return file;
}

export async function addMyFile(
  deps: FileDeps,
  session: Session,
  personId: string,
  { id, kind, title }: Omit<NewFileFields, 'visitId'>,
  upload: Upload,
): Promise<void> {
  const about = { id, patientId: personId, visitId: null, kind, title: title || null, shared: true };
  await storeFile(deps, session, about, upload, async (tx) => {
    const { confirmed } = await requirePerson(tx, session.user.id, personId);
    const most = confirmed ? MAX_UPLOADS.confirmed : MAX_UPLOADS.unconfirmed;
    if ((await files.countUploads(tx, session.user.id, personId)) >= most) {
      throw new AppError('conflict', `You can add up to ${most} files here. Please bring the others to the clinic.`);
    }
    return { action: 'file.added', entity: 'patient', entityId: personId, before: null, after: about };
  });
}

async function requireMine(db: Queryable, userId: string, personId: string): Promise<Person> {
  const person = await findPerson(db, userId, personId);
  if (!person) throw new AppError('not_found', 'We could not find this person among yours.');
  return person;
}

export async function requireConfirmed(db: Queryable, userId: string, personId: string): Promise<void> {
  if (!(await requireMine(db, userId, personId)).confirmed) throw notConfirmed();
}

const notConfirmed = () =>
  new AppError('not_allowed', 'The clinic opens these records after checking who this is, at the first visit.');
