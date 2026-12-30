// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { AppError } from '../../common/errors.ts';
import { findClinic } from './clinic.repository.ts';
import { clinicSchema } from './clinic.schemas.ts';

export const clinicRoutes: FastifyPluginAsyncZod = async (app) => {
  /** What the app shows before anyone signs in. */
  app.get(
    '/clinic',
    { config: { public: true }, schema: { tags: ['Clinic'], response: { 200: clinicSchema } } },
    async () => {
      const clinic = await findClinic(app.db);
      if (!clinic) throw new AppError('not_found', 'This clinic has not been set up yet.');
      return clinic;
    },
  );
};
