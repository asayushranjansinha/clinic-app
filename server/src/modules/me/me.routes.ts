// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { requirePatient } from '../../plugins/authentication.ts';
import { slotsReply } from '../appointments/appointments.schemas.ts';
import { operationBody, operationReply } from '../operations/operations.schemas.ts';
import { idParams, myDoctorsReply, mySlotsQuery, myVisitsReply, peopleReply, queueReply } from './me.schemas.ts';
import { change, getMyDoctors, getMySlots, getMyVisits, getQueue } from './me.service.ts';
import { listPeople } from './people.repository.ts';

const tags = ['Patient side'];

/**
 * Everything a patient's phone may ask for. Each query starts from the signed-in login,
 * so an id from someone else finds nothing.
 */
export const meRoutes: FastifyPluginAsyncZod = async (app) => {
  app.addHook('preHandler', requirePatient);

  app.post(
    '/me/operations',
    { schema: { tags, body: operationBody, response: { 200: operationReply } } },
    async (request) => ({ result: await change(app.db, request.session, request.body) }),
  );

  app.get('/me/people', { schema: { tags, response: { 200: peopleReply } } }, async (request) => ({
    people: await listPeople(app.db, request.session.user.id),
  }));

  app.get('/me/doctors', { schema: { tags, response: { 200: myDoctorsReply } } }, async () => getMyDoctors(app.db));

  app.get(
    '/me/slots',
    { schema: { tags, querystring: mySlotsQuery, response: { 200: slotsReply } } },
    async (request) => getMySlots(app.db, request.session.user.id, request.query),
  );

  app.get('/me/visits', { schema: { tags, response: { 200: myVisitsReply } } }, async (request) =>
    getMyVisits(app.db, request.session.user.id),
  );

  app.get(
    '/me/visits/:id/queue',
    { schema: { tags, params: idParams, response: { 200: queueReply } } },
    async (request) => ({ queue: await getQueue(app.db, request.session.user.id, request.params.id) }),
  );
};
