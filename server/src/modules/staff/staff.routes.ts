// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { requirePermission } from '../../plugins/authentication.ts';
import { listStaff } from './staff.repository.ts';
import { staffReply } from './staff.schemas.ts';

/** Reading only. Changes to staff are operations. */
export const staffRoutes: FastifyPluginAsyncZod = async (app) => {
  app.get(
    '/staff',
    { preHandler: requirePermission('staff.manage'), schema: { tags: ['Staff'], response: { 200: staffReply } } },
    async () => ({ staff: await listStaff(app.db) }),
  );
};
