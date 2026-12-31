// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import { z } from 'zod';
import type { LinkState, PaymentGateway, RefundState } from './gateway.ts';
import { askGateway } from './http.ts';

const API_URL = 'https://api.razorpay.com/v1';

const linkReply = z.object({
  id: z.string(),
  short_url: z.string(),
  status: z.string(),
  // Only money that was really collected is listed.
  payments: z.array(z.object({ payment_id: z.string(), amount: z.coerce.number(), created_at: z.number() })).nullish(),
});
const refundReply = z.object({ id: z.string(), status: z.enum(['pending', 'processed', 'failed']) });
const errorReply = z.object({ error: z.object({ description: z.string() }) });
const reasonOf = (reply: unknown) => errorReply.safeParse(reply).data?.error.description;

/** Payment pages hosted by Razorpay, so card and bank details never reach this server. */
export function razorpayGateway(
  { keyId, keySecret }: { keyId: string; keySecret: string },
  request: typeof fetch = fetch,
): PaymentGateway {
  const authorization = `Basic ${Buffer.from(`${keyId}:${keySecret}`).toString('base64')}`;

  const call = <Reply>(reply: z.ZodType<Reply>, method: 'GET' | 'POST', path: string, body?: object, headers = {}) =>
    askGateway(request, API_URL + path, { method, headers: { authorization, ...headers }, ...(body && { body }) }, { reply, reasonOf });

  const readRefund = ({ id, status }: z.infer<typeof refundReply>): RefundState => ({
    id,
    status: status === 'processed' ? 'done' : status,
  });

  return {
    async createLink({ reference, amount, description, expiresAt }) {
      const { id, short_url: url } = await call(linkReply, 'POST', '/payment_links/', {
        amount,
        currency: 'INR',
        accept_partial: false,
        reference_id: reference,
        description,
        expire_by: Math.floor(expiresAt.getTime() / 1000),
        notify: { sms: false, email: false },
        reminder_enable: false,
      });
      return { id, url };
    },
    async findLink(id): Promise<LinkState> {
      const { status, payments } = await call(linkReply, 'GET', `/payment_links/${encodeURIComponent(id)}`);
      const [payment] = payments ?? [];
      if (status === 'paid' && payment) {
        return {
          status: 'paid',
          paymentId: payment.payment_id,
          amount: payment.amount,
          paidAt: new Date(payment.created_at * 1000),
        };
      }
      return { status: status === 'cancelled' || status === 'expired' ? 'closed' : 'open' };
    },
    async cancelLink(id) {
      await call(linkReply, 'POST', `/payment_links/${encodeURIComponent(id)}/cancel`);
    },
    async refund({ paymentId, amount, key }) {
      const path = `/payments/${encodeURIComponent(paymentId)}/refund`;
      return readRefund(await call(refundReply, 'POST', path, { amount, receipt: key }, { 'X-Refund-Idempotency': key }));
    },
    async findRefund(id) {
      return readRefund(await call(refundReply, 'GET', `/refunds/${encodeURIComponent(id)}`));
    },
  };
}
