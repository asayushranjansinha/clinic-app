// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { requirePermission } from '../../plugins/authentication.ts';
import { accessParams, accessReply, requestsReply } from './access.schemas.ts';
import { getAccess, getRequests } from './access.service.ts';

const tags = ['Patient access'];

/** Reading only. Confirming, linking and taking access away are operations. */
export const accessRoutes: FastifyPluginAsyncZod = async (app) => {
  app.addHook('preHandler', requirePermission('patients.manage'));

  app.get('/requests', { schema: { tags, response: { 200: requestsReply } } }, async () => getRequests(app.db));

  app.get(
    '/patients/:id/access',
    { schema: { tags, params: accessParams, response: { 200: accessReply } } },
    async (request) => getAccess(app.db, request.params.id),
  );
};
