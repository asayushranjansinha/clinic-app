// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import { createHash } from 'node:crypto';
import { AppError } from '../../common/errors.ts';
import type { FileStorage } from '../../common/file-storage.ts';
import { lock, Lock, type Pool, type Queryable, transaction } from '../../db/pool.ts';
import { insertEntry, type NewAuditEntry } from '../audit/audit.repository.ts';
import { CLINIC_ID } from '../clinic/clinic.repository.ts';
import { findVisitPatient } from '../clinical/visits.repository.ts';
import { findPatient } from '../patients/patients.repository.ts';
import type { Session } from '../sessions/sessions.schemas.ts';
import * as files from './files.repository.ts';
import type { NewFileFields } from './files.schemas.ts';
import type { Upload } from './upload.ts';

export interface FileDeps {
  db: Pool;
  storage: FileStorage;
}

export async function addPatientFile(
  deps: FileDeps,
  session: Session,
  patientId: string,
  { id, kind, title, visitId }: NewFileFields,
  upload: Upload,
): Promise<void> {
  const about = { id, patientId, visitId: visitId ?? null, kind, title: title || null, shared: false };
  await storeFile(deps, session, about, upload, async (tx) => {
    if (!(await findPatient(tx, patientId))) throw new AppError('not_found', 'We could not find that patient.');
    if (visitId && (await findVisitPatient(tx, visitId)) !== patientId) {
      throw new AppError('not_found', 'We could not find that visit.');
    }
    return { action: 'file.added', entity: 'patient', entityId: patientId, before: null, after: about };
  });
}

export async function setLogo(deps: FileDeps, session: Session, id: string, upload: Upload): Promise<void> {
  const about = { id, patientId: null, visitId: null, kind: 'logo', title: null, shared: false };
  await storeFile(
    deps,
    session,
    about,
    upload,
    async () => ({ action: 'clinic.logo_changed', entity: 'clinic', entityId: CLINIC_ID, after: { id } }),
    async (tx) => void (await files.replaceLogo(tx, id)),
  );
}

export async function getPatientFile(db: Pool, id: string): Promise<files.StoredFile> {
  const file = await files.findPatientFile(db, id);
  if (!file) throw new AppError('not_found', 'We could not find that file.');
  return file;
}

export async function getLogo(db: Pool): Promise<files.StoredFile> {
  const file = await files.findLogo(db);
  if (!file) throw new AppError('not_found', 'This clinic has no logo.');
  return file;
}

/**
 * Stores a file and its details together. Sending the same file again after a lost reply
 * changes nothing. `check` runs first and says what to write in the activity log.
 */
export async function storeFile(
  { db, storage }: FileDeps,
  session: Session,
  about: Pick<files.NewFile, 'id' | 'patientId' | 'visitId' | 'kind' | 'title' | 'shared'>,
  { bytes, type }: Upload,
  check: (tx: Queryable) => Promise<NewAuditEntry>,
  afterwards: (tx: Queryable) => Promise<void> = async () => {},
): Promise<void> {
  const hash = createHash('sha256').update(bytes).digest();
  const file = { ...about, type, hash, size: bytes.length, uploadedBy: session.user.id };
  const key = await storage.write(bytes);
  let isKept = false;
  try {
    isKept = await transaction(db, async (tx) => {
      await lock(tx, Lock.write);
      const isRepeat = await files.wasUploaded(tx, file);
      if (isRepeat) return false;
      if (isRepeat === false) throw new AppError('conflict', 'This upload was already used. Please add the file again.');
      const entry = await check(tx);
      await files.insertFile(tx, { ...file, key });
      await afterwards(tx);
      await insertEntry(tx, { userId: session.user.id, deviceId: session.deviceId }, entry);
      return true;
    });
  } finally {
    if (!isKept) await storage.delete(key);
  }
}
