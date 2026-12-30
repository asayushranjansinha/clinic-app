// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import { can } from '@clinic/shared';
import { AppError } from '../../common/errors.ts';
import { lock, Lock, type Pool, transaction } from '../../db/pool.ts';
import { insertEntry } from '../audit/audit.repository.ts';
import type { Session } from '../sessions/sessions.schemas.ts';
import { findOperation, insertOperation, momentAgo } from './operations.repository.ts';
import type { OperationRequest } from './operations.schemas.ts';
import type { Change } from './operation.ts';
import { operations } from './registry.ts';

/** A change cannot claim to be older than this, whatever the phone says. */
const MAX_WAIT_SECONDS = 30 * 24 * 60 * 60;

/** Runs a change by staff. */
export async function execute(pool: Pool, session: Session, request: OperationRequest): Promise<unknown> {
  const operation = operations.get(request.type);
  if (!operation) throw new AppError('invalid_input', 'Unknown operation.');
  if (session.audience !== 'staff' || !can(session.user, operation.permission)) {
    throw new AppError('not_allowed', 'Your role does not allow this. Please ask the owner.');
  }
  return runOnce(pool, session, request, operation);
}

/**
 * Runs one change exactly once. A retry with the same id returns the first result,
 * so a phone on a bad network can safely send again until it hears back.
 */
export async function runOnce(
  pool: Pool,
  session: Session,
  { id, type, ...request }: OperationRequest,
  change: Change<any>,
): Promise<unknown> {
  const input = change.input.parse(request.input);
  const actor = { userId: session.user.id, deviceId: session.deviceId };

  return transaction(pool, async (tx) => {
    // One writer at a time, so audit_log.seq becomes visible in order and a syncing
    // phone can never skip a change that committed late.
    await lock(tx, Lock.write);

    const earlier = await findOperation(tx, id);
    if (earlier) {
      if (earlier.userId !== actor.userId || earlier.type !== type) {
        throw new AppError('conflict', 'This request id was already used.');
      }
      return earlier.result;
    }
    const at = await momentAgo(tx, Math.min(request.waitedSeconds, MAX_WAIT_SECONDS));
    const result = await change.run({ tx, session, at, audit: (entry) => insertEntry(tx, actor, entry) }, input);
    await insertOperation(tx, { id, ...actor, type, result });
    return result;
  });
}
