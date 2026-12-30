// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import type { Queryable } from '../../db/pool.ts';
import type { LegalDocument } from './legal.schemas.ts';

export async function findCurrentDocuments(db: Queryable): Promise<LegalDocument[]> {
  const { rows } = await db.query<LegalDocument>(
    `SELECT id, kind, version, title, body, published_at AS "publishedAt"
     FROM current_legal_documents ORDER BY kind DESC`,
  );
  return rows;
}

/** Saves only documents that are still current. Accepting one twice keeps the first record. */
export async function insertAcceptances(
  db: Queryable,
  { userId, deviceId, documentIds }: { userId: string; deviceId: string; documentIds: string[] },
): Promise<void> {
  await db.query(
    `INSERT INTO legal_acceptances (user_id, document_id, device_id)
     SELECT $1, id, $2 FROM current_legal_documents WHERE id = ANY($3::uuid[])
     ON CONFLICT DO NOTHING`,
    [userId, deviceId, documentIds],
  );
}
