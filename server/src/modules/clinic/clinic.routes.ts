// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { requirePermission } from '../../plugins/authentication.ts';
import { clinicSchema, clinicSettingsSchema } from './clinic.schemas.ts';
import { getClinic } from './clinic.service.ts';

const tags = ['Clinic'];

export const clinicRoutes: FastifyPluginAsyncZod = async (app) => {
  /** What the app shows before anyone signs in. The schema leaves out the rest. */
  app.get('/clinic', { config: { public: true }, schema: { tags, response: { 200: clinicSchema } } }, async () =>
    getClinic(app.db),
  );

  app.get(
    '/clinic/settings',
    { preHandler: requirePermission('settings.manage'), schema: { tags, response: { 200: clinicSettingsSchema } } },
    async () => getClinic(app.db),
  );
};
