// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import type { FileType } from '@clinic/shared';
import { ZONE } from '../../db/clinic-time.ts';
import type { Queryable } from '../../db/pool.ts';
import type { PatientFile } from './files.schemas.ts';

/** What the server needs to send a file. */
export interface StoredFile {
  key: string;
  type: FileType;
}

export interface NewFile extends StoredFile {
  id: string;
  /** Null only for the logo. */
  patientId: string | null;
  visitId: string | null;
  kind: string;
  title: string | null;
  size: number;
  hash: Buffer;
  uploadedBy: string;
  /** Whether the patient can open it from the start. */
  shared: boolean;
}

export async function insertFile(tx: Queryable, file: NewFile): Promise<void> {
  await tx.query(
    `INSERT INTO files (id, patient_id, visit_id, kind, title, storage_key, mime, bytes, sha256, uploaded_by, shared_at)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, CASE WHEN $11 THEN now() END)`,
    [
      file.id,
      file.patientId,
      file.visitId,
      file.kind,
      file.title,
      file.key,
      file.type,
      file.size,
      file.hash,
      file.uploadedBy,
      file.shared,
    ],
  );
}

/** Whether this exact upload arrived before, or null when its id was never used. */
export async function wasUploaded(
  tx: Queryable,
  { id, patientId, hash, uploadedBy }: Pick<NewFile, 'id' | 'patientId' | 'hash' | 'uploadedBy'>,
): Promise<boolean | null> {
  const { rows } = await tx.query<{ same: boolean }>(
    `SELECT patient_id IS NOT DISTINCT FROM $2 AND sha256 = $3 AND uploaded_by = $4 AS same FROM files WHERE id = $1`,
    [id, patientId, hash, uploadedBy],
  );
  return rows[0]?.same ?? null;
}

/** The newest first. */
export async function listPatientFiles(db: Queryable, patientId: string): Promise<PatientFile[]> {
  const { rows } = await db.query<PatientFile>(
    `SELECT f.id, f.visit_id AS "visitId", f.kind, f.title, f.mime AS type,
            (f.created_at AT TIME ZONE ${ZONE})::date AS "addedOn",
            json_build_object('id', u.id, 'name', u.name) AS "addedBy", f.shared_at IS NOT NULL AS shared
     FROM files f JOIN users u ON u.id = f.uploaded_by
     WHERE f.patient_id = $1 AND f.archived_at IS NULL ORDER BY f.created_at DESC, f.id DESC`,
    [patientId],
  );
  return rows;
}

export async function findPatientFile(db: Queryable, id: string): Promise<StoredFile | null> {
  const { rows } = await db.query<StoredFile>(
    'SELECT storage_key AS key, mime AS type FROM files WHERE id = $1 AND patient_id IS NOT NULL AND archived_at IS NULL',
    [id],
  );
  return rows[0] ?? null;
}

export async function findLogo(db: Queryable): Promise<StoredFile | null> {
  const { rows } = await db.query<StoredFile>(
    'SELECT f.storage_key AS key, f.mime AS type FROM clinic_settings c JOIN files f ON f.id = c.logo_file_id',
  );
  return rows[0] ?? null;
}

export interface FileDetails {
  patientId: string;
  kind: string;
  title: string | null;
  shared: boolean;
}

export async function lockPatientFile(tx: Queryable, id: string): Promise<FileDetails | null> {
  const { rows } = await tx.query<FileDetails>(
    `SELECT patient_id AS "patientId", kind, title, shared_at IS NOT NULL AS shared FROM files
     WHERE id = $1 AND patient_id IS NOT NULL AND archived_at IS NULL FOR UPDATE`,
    [id],
  );
  return rows[0] ?? null;
}

export async function updateDetails(tx: Queryable, id: string, kind: string, title: string | null): Promise<void> {
  await tx.query('UPDATE files SET kind = $2, title = $3 WHERE id = $1', [id, kind, title]);
}

export async function setShared(tx: Queryable, id: string, shared: boolean): Promise<void> {
  await tx.query('UPDATE files SET shared_at = CASE WHEN $2 THEN now() END WHERE id = $1', [id, shared]);
}

export async function archive(tx: Queryable, id: string): Promise<void> {
  await tx.query('UPDATE files SET archived_at = now() WHERE id = $1', [id]);
}

/** Puts another logo, or none, in place. Returns the id of the one before. */
export async function replaceLogo(tx: Queryable, id: string | null): Promise<string | null> {
  const { rows } = await tx.query<{ before: string | null }>(
    `UPDATE clinic_settings c SET logo_file_id = $1 FROM (SELECT logo_file_id AS before FROM clinic_settings) old
     RETURNING old.before`,
    [id],
  );
  const before = rows[0]?.before ?? null;
  if (before) await archive(tx, before);
  return before;
}
