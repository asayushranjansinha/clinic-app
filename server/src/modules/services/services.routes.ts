// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { requirePermission } from '../../plugins/authentication.ts';
import { listServices } from './services.repository.ts';
import { servicesReply } from './services.schemas.ts';

export const servicesRoutes: FastifyPluginAsyncZod = async (app) => {
  /** The price list. Everyone who makes bills needs it; only the owner changes it. */
  app.get(
    '/services',
    { preHandler: requirePermission('payments.take'), schema: { tags: ['Clinic'], response: { 200: servicesReply } } },
    async () => ({ services: await listServices(app.db) }),
  );
};
