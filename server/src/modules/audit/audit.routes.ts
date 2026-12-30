// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { requirePermission } from '../../plugins/authentication.ts';
import { findEntries } from './audit.repository.ts';
import { auditQuery, auditReply } from './audit.schemas.ts';

export const auditRoutes: FastifyPluginAsyncZod = async (app) => {
  app.get(
    '/audit',
    {
      preHandler: requirePermission('audit.view'),
      schema: { tags: ['Activity'], querystring: auditQuery, response: { 200: auditReply } },
    },
    async (request) => ({ entries: await findEntries(app.db, request.query) }),
  );
};
