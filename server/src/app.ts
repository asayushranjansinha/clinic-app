// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import rateLimit from '@fastify/rate-limit';
import Fastify, { type FastifyInstance } from 'fastify';
import { ZodError } from 'zod';
import { type CodeSender, LoginCodes } from './auth/codes.ts';
import { authRoutes } from './auth/routes.ts';
import { Sessions } from './auth/sessions.ts';
import type { Config } from './config.ts';
import type { Pool } from './db.ts';
import { AppError } from './errors.ts';
import { legalRoutes } from './legal-routes.ts';
import { guardSessions } from './session-guard.ts';
import { staffRoutes } from './staff-routes.ts';

export interface AppDeps {
  config: Config;
  pool: Pool;
  sendCode: CodeSender;
}

export async function buildApp({ config, pool, sendCode }: AppDeps): Promise<FastifyInstance> {
  const app = Fastify({
    trustProxy: config.TRUST_PROXY,
    bodyLimit: 256 * 1024,
    // Logs carry the route pattern, never the URL, body or headers, which may hold patient details.
    logger:
      config.NODE_ENV === 'test'
        ? false
        : { serializers: { req: (req) => ({ method: req.method, route: req.routeOptions?.url }) } },
  });

  app.setErrorHandler((error, request, reply) => {
    if (error instanceof AppError) {
      return reply.status(error.status).send({ error: { code: error.code, message: error.message, ...error.details } });
    }
    if (error instanceof ZodError) {
      const message = error.issues[0]?.message ?? 'Please check what you entered.';
      return reply.status(400).send({ error: { code: 'invalid_input', message } });
    }
    const status = (error as { statusCode?: number }).statusCode ?? 500;
    if (status === 429) {
      return reply.status(429).send({ error: { code: 'too_many_requests', message: 'Too many requests. Slow down.' } });
    }
    if (status < 500) {
      return reply.status(status).send({ error: { code: 'invalid_input', message: 'The request was not understood.' } });
    }
    request.log.error(error);
    return reply.status(500).send({ error: { code: 'internal', message: 'Something went wrong. Please try again.' } });
  });

  await app.register(rateLimit, { max: 300, timeWindow: '1 minute' });

  const sessions = new Sessions(pool, config.SERVER_SECRET);
  const codes = new LoginCodes(pool, config.SERVER_SECRET, sendCode);
  guardSessions(app, sessions);

  app.get('/health', async () => {
    await pool.query('SELECT 1');
    return { ok: true };
  });

  /** What the app shows before anyone signs in. */
  app.get('/v1/clinic', async () => {
    const { rows } = await pool.query('SELECT name, phone, address, specialties FROM clinic_settings');
    if (!rows[0]) throw new AppError('not_found', 'This clinic has not been set up yet.');
    return rows[0];
  });

  authRoutes(app, { pool, sessions, codes });
  legalRoutes(app, pool, sessions);
  staffRoutes(app, pool);

  const cleanup = setInterval(() => codes.deleteOld().catch((error) => app.log.error(error)), 24 * 60 * 60 * 1000);
  cleanup.unref();
  app.addHook('onClose', async () => clearInterval(cleanup));

  return app;
}
