// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import { ZONE } from '../../db/clinic-time.ts';
import type { Queryable } from '../../db/pool.ts';
import type { StoredFile } from '../files/files.repository.ts';
import type { MyFile } from './records.schemas.ts';

/**
 * Files of this login's people that it may see. $1 is the login. Before the clinic confirms
 * a person, only what this login added itself is there.
 */
const MINE = `FROM files f JOIN patients p ON p.id = f.patient_id AND p.user_id = $1 AND p.archived_at IS NULL
  WHERE f.archived_at IS NULL AND f.shared_at IS NOT NULL
    AND (p.access_confirmed_at IS NOT NULL OR f.uploaded_by = $1)`;
const ADDED_TODAY = `(f.created_at AT TIME ZONE ${ZONE})::date = (now() AT TIME ZONE ${ZONE})::date`;

/** The newest first. */
export async function listMyFiles(db: Queryable, userId: string, personId: string): Promise<MyFile[]> {
  const { rows } = await db.query<MyFile>(
    `SELECT f.id, f.kind, f.title, f.mime AS type, (f.created_at AT TIME ZONE ${ZONE})::date AS "addedOn",
            f.uploaded_by = $1 AS mine, f.uploaded_by = $1 AND ${ADDED_TODAY} AS "canRemove"
     ${MINE} AND f.patient_id = $2 ORDER BY f.created_at DESC, f.id DESC`,
    [userId, personId],
  );
  return rows;
}

export async function findMyFile(db: Queryable, userId: string, id: string): Promise<StoredFile | null> {
  const { rows } = await db.query<StoredFile>(`SELECT f.storage_key AS key, f.mime AS type ${MINE} AND f.id = $2`, [userId, id]);
  return rows[0] ?? null;
}

/** Null unless this login added the file. */
export async function lockMyUpload(
  tx: Queryable,
  userId: string,
  id: string,
): Promise<{ patientId: string; title: string | null; addedToday: boolean } | null> {
  const { rows } = await tx.query<{ patientId: string; title: string | null; addedToday: boolean }>(
    `SELECT f.patient_id AS "patientId", f.title, ${ADDED_TODAY} AS "addedToday"
     ${MINE} AND f.uploaded_by = $1 AND f.id = $2 FOR UPDATE OF f`,
    [userId, id],
  );
  return rows[0] ?? null;
}

/** Counts removed ones too, as the server keeps them. */
export async function countUploads(db: Queryable, userId: string, personId: string): Promise<number> {
  const { rows } = await db.query<{ count: number }>(
    'SELECT count(*) AS count FROM files WHERE patient_id = $2 AND uploaded_by = $1',
    [userId, personId],
  );
  return rows[0]!.count;
}
