// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { requirePermission } from '../../plugins/authentication.ts';
import { patientParams, patientRecoveryReply, recoveryReply } from './recovery.schemas.ts';
import { getPatientRecovery, getRecovery } from './recovery.service.ts';

const tags = ['Bringing patients back'];

/** Reading only. Calls, messages and reminders are written down through operations. */
export const recoveryRoutes: FastifyPluginAsyncZod = async (app) => {
  app.addHook('preHandler', requirePermission('recovery.view'));

  app.get('/recovery', { schema: { tags, response: { 200: recoveryReply } } }, async () => getRecovery(app.db));

  app.get(
    '/patients/:id/recovery',
    { schema: { tags, params: patientParams, response: { 200: patientRecoveryReply } } },
    async (request) => getPatientRecovery(app.db, request.params.id),
  );
};
