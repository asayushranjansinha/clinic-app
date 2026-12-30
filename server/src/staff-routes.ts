// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import type { Pool } from './db.ts';
import { execute } from './operations/execute.ts';
import { requirePermission } from './session-guard.ts';

const operationBody = z.object({ id: z.uuid(), type: z.string().max(60), input: z.unknown() });
const auditQuery = z.object({
  before: z.coerce.number().int().optional(),
  limit: z.coerce.number().int().min(1).max(100).default(50),
});

export function staffRoutes(app: FastifyInstance, pool: Pool): void {
  app.post('/v1/operations', async (request) => {
    const body = operationBody.parse(request.body);
    return { result: await execute(pool, request.session, body) };
  });

  app.get('/v1/staff', { preHandler: requirePermission('staff.manage') }, async () => {
    const { rows } = await pool.query(
      `SELECT u.id, u.name, u.phone, u.is_owner AS "isOwner", u.is_doctor AS "isDoctor",
              u.is_reception AS "isReception", u.specialty, u.registration_no AS "registrationNo",
              u.active, u.version,
              coalesce(json_agg(json_build_object('id', d.id, 'name', d.name, 'lastSeenAt', d.last_seen_at)
                       ORDER BY d.last_seen_at DESC) FILTER (WHERE d.id IS NOT NULL), '[]') AS devices
       FROM users u
       LEFT JOIN devices d ON d.user_id = u.id AND d.audience = 'staff'
                          AND d.revoked_at IS NULL AND d.expires_at > now()
       WHERE u.is_owner OR u.is_doctor OR u.is_reception
       GROUP BY u.id ORDER BY u.active DESC, u.name`,
    );
    return { staff: rows };
  });

  /** Newest first. Page back by passing the last `seq` as `before`. */
  app.get('/v1/audit', { preHandler: requirePermission('audit.view') }, async (request) => {
    const { before, limit } = auditQuery.parse(request.query);
    const { rows } = await pool.query(
      `SELECT a.seq, a.action, a.at, author.name AS "byName", subject.name AS "aboutName"
       FROM audit_log a
       LEFT JOIN users author ON author.id = a.user_id
       LEFT JOIN devices device ON a.entity = 'device' AND device.id = a.entity_id
       LEFT JOIN users subject ON subject.id = CASE a.entity WHEN 'user' THEN a.entity_id ELSE device.user_id END
       WHERE $1::bigint IS NULL OR a.seq < $1
       ORDER BY a.seq DESC LIMIT $2`,
      [before ?? null, limit],
    );
    return { entries: rows };
  });
}
