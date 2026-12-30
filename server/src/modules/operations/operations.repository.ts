// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import type { Queryable } from '../../db/pool.ts';

export interface SavedOperation {
  id: string;
  userId: string;
  deviceId: string;
  type: string;
  result: unknown;
}

/** The moment `seconds` ago, on the database's clock. */
export async function momentAgo(tx: Queryable, seconds: number): Promise<Date> {
  const { rows } = await tx.query<{ at: Date }>('SELECT now() - make_interval(secs => $1) AS at', [seconds]);
  return rows[0]!.at;
}

export async function findOperation(
  tx: Queryable,
  id: string,
): Promise<Pick<SavedOperation, 'userId' | 'type' | 'result'> | null> {
  const { rows } = await tx.query('SELECT user_id AS "userId", type, result FROM operations WHERE id = $1', [id]);
  return rows[0] ?? null;
}

export async function insertOperation(tx: Queryable, operation: SavedOperation): Promise<void> {
  await tx.query('INSERT INTO operations (id, user_id, device_id, type, result) VALUES ($1, $2, $3, $4, $5)', [
    operation.id,
    operation.userId,
    operation.deviceId,
    operation.type,
    JSON.stringify(operation.result),
  ]);
}
