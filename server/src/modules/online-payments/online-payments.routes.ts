// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { AppError } from '../../common/errors.ts';
import { requirePatient } from '../../plugins/authentication.ts';
import { paymentParams, personParams, startBody, startReply, statusReply } from './online-payments.schemas.ts';
import { checkMyPayment, type PaymentDeps, startPayment } from './online-payments.service.ts';

const tags = ['Patient side'];

/** Paying the clinic inside the app. */
export const onlinePaymentsRoutes: FastifyPluginAsyncZod = async (app) => {
  app.addHook('preHandler', requirePatient);
  const deps = (): PaymentDeps => {
    if (!app.gateway) throw new AppError('not_allowed', 'This clinic does not take payments in the app.');
    return { db: app.db, gateway: app.gateway };
  };

  app.post(
    '/me/people/:id/payments',
    { schema: { tags, params: personParams, body: startBody, response: { 200: startReply } } },
    async (request) => startPayment(deps(), request.session.user.id, request.params.id, request.body.amount),
  );

  app.get(
    '/me/payments/:id',
    { schema: { tags, params: paymentParams, response: { 200: statusReply } } },
    async (request) => ({ status: await checkMyPayment(deps(), request.session.user.id, request.params.id) }),
  );
};
