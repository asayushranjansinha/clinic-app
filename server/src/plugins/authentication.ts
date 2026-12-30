// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import { can, type Permission } from '@clinic/shared';
import type { FastifyRequest } from 'fastify';
import fp from 'fastify-plugin';
import { AppError } from '../common/errors.ts';
import type { Session } from '../modules/sessions/sessions.schemas.ts';
import { SessionsService } from '../modules/sessions/sessions.service.ts';

declare module 'fastify' {
  interface FastifyInstance {
    sessions: SessionsService;
  }
  interface FastifyRequest {
    /** Set on every route except those marked public. */
    session: Session;
  }
  interface FastifyContextConfig {
    /** Open to anyone, signed in or not. */
    public?: boolean;
    /** Allowed before accepting the current terms and privacy policy. */
    beforeTerms?: boolean;
  }
}

/** Routes in the same scope are private unless marked otherwise, so forgetting a check fails safe. */
export const authentication = fp(
  async (app) => {
    app.decorate('sessions', new SessionsService(app.db, app.config.SERVER_SECRET));
    app.decorateRequest('session', null as unknown as Session);
    app.addHook('onRequest', async (request) => {
      const { config } = request.routeOptions;
      if (config.public) return;
      const token = /^Bearer (.+)$/.exec(request.headers.authorization ?? '')?.[1];
      if (!token) throw new AppError('signed_out', 'Please sign in.');
      request.session = await app.sessions.authenticate(token);
      if (request.session.termsPending && !config.beforeTerms) {
        throw new AppError('terms_required', 'Please accept the current terms and privacy policy first.');
      }
    });
  },
  { name: 'authentication' },
);

/** A preHandler for the patient side. Staff use their own routes, even for their own records. */
export async function requirePatient(request: FastifyRequest): Promise<void> {
  if (request.session.audience !== 'patient') throw new AppError('not_allowed', 'This is only for patients.');
}

/** A preHandler that lets only staff with this permission through. */
export function requirePermission(permission: Permission) {
  return async (request: FastifyRequest): Promise<void> => {
    const { audience, user } = request.session;
    if (audience !== 'staff' || !can(user, permission)) {
      throw new AppError('not_allowed', 'Your role does not allow this. Please ask the owner.');
    }
  };
}
