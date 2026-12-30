// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import type { Sessions } from './auth/sessions.ts';
import type { Pool } from './db.ts';
import { AppError } from './errors.ts';

const acceptBody = z.object({ documentIds: z.array(z.uuid()).min(1).max(10) });

export function legalRoutes(app: FastifyInstance, pool: Pool, sessions: Sessions): void {
  /** Public, so anyone can read the documents before signing in. */
  app.get('/v1/legal', async () => {
    const { rows } = await pool.query(
      `SELECT id, kind, version, title, body, published_at AS "publishedAt"
       FROM current_legal_documents ORDER BY kind DESC`,
    );
    return { documents: rows };
  });

  /**
   * Saves that this person accepted the versions they were shown. The app names them, so
   * a version published while they were reading is never accepted unseen.
   */
  app.post('/v1/legal/accept', async (request) => {
    const { documentIds } = acceptBody.parse(request.body);
    const { deviceId, user } = request.session;
    await pool.query(
      `INSERT INTO legal_acceptances (user_id, document_id, device_id)
       SELECT $1, id, $2 FROM current_legal_documents WHERE id = ANY($3::uuid[])
       ON CONFLICT DO NOTHING`,
      [user.id, deviceId, documentIds],
    );
    const session = await sessions.load(deviceId);
    if (session.termsPending) {
      throw new AppError('conflict', 'These documents were just updated. Please read the new version.');
    }
    return { session };
  });
}
