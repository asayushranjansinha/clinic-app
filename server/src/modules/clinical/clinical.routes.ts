// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { requirePermission } from '../../plugins/authentication.ts';
import { latestPrescriptionReply, patientParams, recordReply, setupReply } from './clinical.schemas.ts';
import { getLatestPrescription, getRecord, getSetup } from './clinical.service.ts';

const tags = ['Clinical'];

/** For doctors only, except printing. An owner who is not a doctor is refused, like everyone else. */
export const clinicalRoutes: FastifyPluginAsyncZod = async (app) => {
  const doctorsOnly = { preHandler: requirePermission('clinical.read') };

  app.get(
    '/patients/:id/record',
    { ...doctorsOnly, schema: { tags, params: patientParams, response: { 200: recordReply } } },
    async (request) => getRecord(app.db, request.params.id),
  );

  app.get(
    '/patients/:id/prescription',
    {
      preHandler: requirePermission('prescriptions.print'),
      schema: { tags, params: patientParams, response: { 200: latestPrescriptionReply } },
    },
    async (request) => getLatestPrescription(app.db, request.params.id),
  );

  /** The signed-in doctor's own form, services and chart. */
  app.get('/setup', { ...doctorsOnly, schema: { tags, response: { 200: setupReply } } }, async (request) =>
    getSetup(app.db, request.session.user),
  );
};
