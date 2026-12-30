// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import type { Queryable } from '../../db/pool.ts';
import type { AuditListItem } from './audit.schemas.ts';

export interface Actor {
  userId: string | null;
  deviceId: string | null;
}

export interface NewAuditEntry {
  action: string;
  entity: string;
  entityId: string;
  before?: unknown;
  after?: unknown;
}

/** Records a change in the same transaction as the change itself. Never pass secrets. */
export async function insertEntry(tx: Queryable, actor: Actor, entry: NewAuditEntry): Promise<void> {
  await tx.query(
    `INSERT INTO audit_log (user_id, device_id, action, entity, entity_id, before, after)
     VALUES ($1, $2, $3, $4, $5, $6, $7)`,
    [actor.userId, actor.deviceId, entry.action, entry.entity, entry.entityId, json(entry.before), json(entry.after)],
  );
}

/** Newest first. Page back by passing the last `seq` as `before`. */
export async function findEntries(
  db: Queryable,
  { before, limit }: { before?: number | undefined; limit: number },
): Promise<AuditListItem[]> {
  const { rows } = await db.query<AuditListItem>(
    `SELECT a.seq, a.action, a.at, author.name AS "byName", coalesce(subject.name, patient.full_name, service.title) AS "aboutName"
     FROM audit_log a
     LEFT JOIN users author ON author.id = a.user_id
     LEFT JOIN devices device ON a.entity = 'device' AND device.id = a.entity_id
     LEFT JOIN users subject ON subject.id = CASE a.entity WHEN 'user' THEN a.entity_id ELSE device.user_id END
     LEFT JOIN appointments visit ON a.entity = 'appointment' AND visit.id = a.entity_id
     LEFT JOIN patients patient ON patient.id = CASE a.entity WHEN 'patient' THEN a.entity_id ELSE visit.patient_id END
     LEFT JOIN services service ON a.entity = 'service' AND service.id = a.entity_id
     WHERE $1::bigint IS NULL OR a.seq < $1
     ORDER BY a.seq DESC LIMIT $2`,
    [before ?? null, limit],
  );
  return rows;
}

function json(value: unknown): string | null {
  return value === undefined ? null : JSON.stringify(value);
}
