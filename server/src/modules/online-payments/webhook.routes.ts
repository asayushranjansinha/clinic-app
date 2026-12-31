// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import type { FastifyPluginAsync } from 'fastify';
import { z } from 'zod';
import { AppError } from '../../common/errors.ts';
import { acceptRawJson, isSignedBy } from '../../common/signature.ts';
import type { PaymentGateway } from '../../payment-gateways/gateway.ts';
import { findPayment } from './online-payments.repository.ts';
import { checkPayment } from './online-payments.service.ts';

const eventSchema = z.object({
  payload: z.object({ payment_link: z.object({ entity: z.object({ reference_id: z.uuid() }) }) }),
});

/** Razorpay calls this when something happens to a payment page. */
export const razorpayWebhook: FastifyPluginAsync<{ secret: string; gateway: PaymentGateway }> = async (
  app,
  { secret, gateway },
) => {
  acceptRawJson(app);
  app.post<{ Body: Buffer }>('/webhooks/razorpay', { config: { public: true } }, async (request) => {
    const signature = String(request.headers['x-razorpay-signature'] ?? '');
    if (!isSignedBy(secret, request.body, signature)) throw new AppError('not_allowed', 'Wrong signature.');
    // Events may come late, twice or out of order, so this one only says which payment to ask about.
    const event = eventSchema.safeParse(JSON.parse(request.body.toString('utf8')));
    const id = event.data?.payload.payment_link.entity.reference_id;
    if (id && (await findPayment(app.db, id))) await checkPayment({ db: app.db, gateway }, id);
    return { ok: true };
  });
};
