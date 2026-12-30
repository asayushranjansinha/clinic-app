// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { requirePermission } from '../../plugins/authentication.ts';
import { findToday, listDoctors } from './schedule.repository.ts';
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
      const [today, doctors] = await Promise.all([findToday(app.db), listDoctors(app.db)]);
      return { today, doctors };
    },
  );
};
