// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import { lock, Lock, type Pool, transaction } from '../../db/pool.ts';
import { insertEntry } from '../audit/audit.repository.ts';

/** Two nights, so a request on a Saturday evening survives a closed Sunday. */
const ANSWER_WITHIN_HOURS = 48;

/** Frees the times held by requests nobody answered. Returns how many there were. */
export async function expireRequests(pool: Pool): Promise<number> {
  return transaction(pool, async (tx) => {
    await lock(tx, Lock.write);
    const { rows } = await tx.query<{ id: string }>(
      `UPDATE appointments SET status = 'cancelled', version = version + 1, updated_at = now()
       WHERE status = 'requested' AND (created_at < now() - make_interval(hours => $1) OR ends_at <= now())
       RETURNING id`,
      [ANSWER_WITHIN_HOURS],
    );
    for (const { id } of rows) {
      const entry = { action: 'appointment.expired', entity: 'appointment', entityId: id, after: { status: 'cancelled' } };
      await insertEntry(tx, { userId: null, deviceId: null }, entry);
    }
    return rows.length;
  });
}
