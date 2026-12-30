// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { requirePermission } from '../../plugins/authentication.ts';
import {
  appointmentReply,
  dayQuery,
  dayReply,
  idParams,
  patientVisitsReply,
  slotsQuery,
  slotsReply,
} from './appointments.schemas.ts';
import { expireRequests } from './expiry.ts';
import { findSlots, getAppointment, getDay, getPatientVisits } from './appointments.service.ts';

const EXPIRY_CHECK_MS = 5 * 60 * 1000;
const tags = ['Appointments'];

/** Reading only. Booking, moving and every step of a visit are operations. */
export const appointmentsRoutes: FastifyPluginAsyncZod = async (app) => {
  app.addHook('preHandler', requirePermission('schedule.manage'));

  const expiry = setInterval(() => expireRequests(app.db).catch((error) => app.log.error(error)), EXPIRY_CHECK_MS);
  expiry.unref();
  app.addHook('onClose', async () => clearInterval(expiry));

  /** Everyone expected or seen on a day. Today when no date is given. */
  app.get(
    '/appointments',
    { schema: { tags, querystring: dayQuery, response: { 200: dayReply } } },
    async (request) => getDay(app.db, request.query.date),
  );

  app.get(
    '/appointments/:id',
    { schema: { tags, params: idParams, response: { 200: appointmentReply } } },
    async (request) => getAppointment(app.db, request.params.id),
  );

  app.get(
    '/patients/:id/appointments',
    { schema: { tags, params: idParams, response: { 200: patientVisitsReply } } },
    async (request) => getPatientVisits(app.db, request.params.id),
  );

  app.get(
    '/slots',
    { schema: { tags, querystring: slotsQuery, response: { 200: slotsReply } } },
    async (request) => findSlots(app.db, request.query),
  );
};
