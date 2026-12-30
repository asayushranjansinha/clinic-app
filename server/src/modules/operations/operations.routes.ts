// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { operationBody, operationReply } from './operations.schemas.ts';
import { execute } from './operations.service.ts';

export const operationsRoutes: FastifyPluginAsyncZod = async (app) => {
  /** Every change goes through here, so each one is permission-checked, logged and safe to retry. */
  app.post(
    '/operations',
    { schema: { tags: ['Changes'], body: operationBody, response: { 200: operationReply } } },
    async (request) => ({ result: await execute(app.db, request.session, request.body) }),
  );
};
