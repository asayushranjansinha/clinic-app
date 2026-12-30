// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { requirePermission } from '../../plugins/authentication.ts';
import { accountReply, cashReply, collectionsReply, dayQuery, patientParams } from './billing.schemas.ts';
import { getAccount, getCashDay, getCollections } from './billing.service.ts';

const tags = ['Money'];

/** Reading only. Bills, payments and cash counts change through operations. */
export const billingRoutes: FastifyPluginAsyncZod = async (app) => {
  app.get(
    '/patients/:id/account',
    {
      preHandler: requirePermission('payments.take'),
      schema: { tags, params: patientParams, response: { 200: accountReply } },
    },
    async (request) => getAccount(app.db, request.params.id),
  );

  /** Cash only, for whoever counts the drawer. Defaults to the clinic's today. */
  app.get(
    '/cash',
    { preHandler: requirePermission('cash.close'), schema: { tags, querystring: dayQuery, response: { 200: cashReply } } },
    async (request) => getCashDay(app.db, request.query.date),
  );

  app.get(
    '/reports/collections',
    {
      preHandler: requirePermission('reports.view'),
      schema: { tags, querystring: dayQuery, response: { 200: collectionsReply } },
    },
    async (request) => getCollections(app.db, request.query.date),
  );
};
