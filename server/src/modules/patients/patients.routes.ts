// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { requirePermission } from '../../plugins/authentication.ts';
import { patientParams, patientReply, searchBody, searchReply } from './patients.schemas.ts';
import { getPatient, searchPatients } from './patients.service.ts';

const tags = ['Patients'];

/** Reading only. Changes to patients are operations. */
export const patientsRoutes: FastifyPluginAsyncZod = async (app) => {
  app.addHook('preHandler', requirePermission('patients.manage'));

  /** A POST, because names and numbers in a web address would end up in proxy logs. */
  app.post(
    '/patients/search',
    { schema: { tags, body: searchBody, response: { 200: searchReply } } },
    async (request) => searchPatients(app.db, request.body.text),
  );

  app.get(
    '/patients/:id',
    { schema: { tags, params: patientParams, response: { 200: patientReply } } },
    async (request) => getPatient(app.db, request.params.id),
  );
};
