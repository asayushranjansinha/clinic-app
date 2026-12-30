// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { clinicNow } from '../../db/clinic-time.ts';
import { requirePermission } from '../../plugins/authentication.ts';
import { listDoctors } from './schedule.repository.ts';
import { doctorsReply } from './schedule.schemas.ts';

/** Reading only. Changes to hours and time off are operations. */
export const scheduleRoutes: FastifyPluginAsyncZod = async (app) => {
  app.get(
    '/doctors',
    {
      preHandler: requirePermission('schedule.manage'),
      schema: { tags: ['Schedule'], response: { 200: doctorsReply } },
    },
    async () => {
      const [{ today }, doctors] = await Promise.all([clinicNow(app.db), listDoctors(app.db)]);
      return { today, doctors };
    },
  );
};
