// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import { can } from '@clinic/shared';
import { audit } from '../audit.ts';
import type { Session } from '../auth/sessions.ts';
import { lock, Lock, type Pool, transaction } from '../db.ts';
import { AppError } from '../errors.ts';
import { operations } from './registry.ts';

export interface OperationRequest {
  id: string;
  type: string;
  input?: unknown;
}

/**
 * Runs one change exactly once. A retry with the same id returns the first result,
 * so a phone on a bad network can safely send again until it hears back.
 */
export async function execute(pool: Pool, session: Session, request: OperationRequest): Promise<unknown> {
  const operation = operations.get(request.type);
  if (!operation) throw new AppError('invalid_input', 'Unknown operation.');
  if (session.audience !== 'staff' || !can(session.user, operation.permission)) {
    throw new AppError('not_allowed', 'You do not have permission to do this.');
  }
  const input = operation.input.parse(request.input);
  const actor = { userId: session.user.id, deviceId: session.deviceId };

  return transaction(pool, async (tx) => {
    // One writer at a time, so audit_log.seq becomes visible in order and a syncing
    // phone can never skip a change that committed late.
    await lock(tx, Lock.write);

    const { rows } = await tx.query<{ user_id: string; type: string; result: unknown }>(
      'SELECT user_id, type, result FROM operations WHERE id = $1',
      [request.id],
    );
    const earlier = rows[0];
    if (earlier) {
      if (earlier.user_id !== session.user.id || earlier.type !== request.type) {
        throw new AppError('conflict', 'This request id was already used.');
      }
      return earlier.result;
    }

    const result = await operation.run({ tx, session, audit: (entry) => audit(tx, actor, entry) }, input);
    await tx.query('INSERT INTO operations (id, user_id, device_id, type, result) VALUES ($1, $2, $3, $4, $5)', [
      request.id,
      session.user.id,
      session.deviceId,
      request.type,
      JSON.stringify(result),
    ]);
    return result;
  });
}
