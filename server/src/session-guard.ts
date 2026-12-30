// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import { can, type Permission } from '@clinic/shared';
import type { FastifyInstance, FastifyRequest } from 'fastify';
import type { Session, Sessions } from './auth/sessions.ts';
import { AppError } from './errors.ts';

declare module 'fastify' {
  interface FastifyRequest {
    /** Set for every route except those listed in PUBLIC_ROUTES. */
    session: Session;
  }
}

const PUBLIC_ROUTES = new Set([
  '/health',
  '/v1/clinic',
  '/v1/auth/login',
  '/v1/auth/refresh',
  '/v1/patient-auth/code',
  '/v1/patient-auth/verify',
]);

/** Routes are private unless listed above, so forgetting a check fails safe. */
export function guardSessions(app: FastifyInstance, sessions: Sessions): void {
  app.decorateRequest('session', null as unknown as Session);
  app.addHook('onRequest', async (request) => {
    if (PUBLIC_ROUTES.has(request.routeOptions.url ?? '')) return;
    const token = /^Bearer (.+)$/.exec(request.headers.authorization ?? '')?.[1];
    if (!token) throw new AppError('signed_out', 'Please sign in.');
    request.session = await sessions.authenticate(token);
  });
}

export function requirePermission(permission: Permission) {
  return async (request: FastifyRequest): Promise<void> => {
    const { audience, user } = request.session;
    if (audience !== 'staff' || !can(user, permission)) {
      throw new AppError('not_allowed', 'You do not have permission to see this.');
    }
  };
}
