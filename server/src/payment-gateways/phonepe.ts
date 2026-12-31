// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import { z } from 'zod';
import { GatewayError, type LinkState, type PaymentGateway, type RefundState } from './gateway.ts';
import { askGateway, type GatewayRequest } from './http.ts';

/** The sandbox takes PhonePe's test money only. */
const SANDBOX = 'https://api-preprod.phonepe.com/apis/pg-sandbox';
const HOSTS = {
  test: { api: SANDBOX, token: `${SANDBOX}/v1/oauth/token` },
  live: { api: 'https://api.phonepe.com/apis/pg', token: 'https://api.phonepe.com/apis/identity-manager/v1/oauth/token' },
};

/** What PhonePe allows for a payment page, in seconds. */
const EXPIRY = { least: 300, most: 3600 };
/** A token is renewed this long before it ends, so it cannot end on the way. */
const RENEW_BEFORE_MS = 60_000;

const state = z.enum(['PENDING', 'COMPLETED', 'FAILED']);
const tokenReply = z.object({ access_token: z.string(), expires_at: z.number() });
const payReply = z.object({ redirectUrl: z.url() });
const orderReply = z.object({
  state,
  amount: z.coerce.number(),
  expireAt: z.number().optional(),
  paymentDetails: z.array(z.object({ state, timestamp: z.number() })).nullish(),
});
const refundReply = z.object({ state });
const errorReply = z.object({ message: z.string() });
const reasonOf = (reply: unknown) => errorReply.safeParse(reply).data?.message;

const REFUND_STATES = { PENDING: 'pending', COMPLETED: 'done', FAILED: 'failed' } as const;

export interface PhonePeSettings {
  clientId: string;
  clientSecret: string;
  clientVersion: string;
  isLive: boolean;
  /** Where the payment page sends people afterwards. */
  returnUrl: string;
}

/**
 * Payment pages hosted by PhonePe. PhonePe knows payments and refunds by our own ids,
 * so those are also the ids handed out here.
 */
export function phonePeGateway(
  { clientId, clientSecret, clientVersion, isLive, returnUrl }: PhonePeSettings,
  request: typeof fetch = fetch,
): PaymentGateway {
  const hosts = isLive ? HOSTS.live : HOSTS.test;
  let token: { value: string; renewAt: number } | null = null;

  async function getToken(): Promise<string> {
    if (token && token.renewAt > Date.now()) return token.value;
    const body = new URLSearchParams({
      client_id: clientId,
      client_version: clientVersion,
      client_secret: clientSecret,
      grant_type: 'client_credentials',
    });
    try {
      const reply = await askGateway(request, hosts.token, { method: 'POST', headers: {}, body }, { reply: tokenReply, reasonOf });
      token = { value: reply.access_token, renewAt: reply.expires_at * 1000 - RENEW_BEFORE_MS };
      return token.value;
    } catch (error) {
      // Refused keys say nothing about the payment itself.
      if (error instanceof GatewayError) throw new GatewayError(`PhonePe sign-in failed. ${error.message}`, { isFinal: false });
      throw error;
    }
  }

  async function call<Reply>(reply: z.ZodType<Reply>, method: GatewayRequest['method'], path: string, body?: object): Promise<Reply> {
    const ask = async () => {
      const headers = { authorization: `O-Bearer ${await getToken()}` };
      return askGateway(request, hosts.api + path, { method, headers, ...(body && { body }) }, { reply, reasonOf });
    };
    try {
      return await ask();
    } catch (error) {
      if (!(error instanceof GatewayError) || error.status !== 401) throw error;
      // PhonePe may end a token early. Nothing was done yet, so asking again is safe.
      token = null;
      return ask();
    }
  }

  const findRefund = async (id: string): Promise<RefundState> => {
    const reply = await call(refundReply, 'GET', `/payments/v2/refund/${encodeURIComponent(id)}/status`);
    return { id, status: REFUND_STATES[reply.state] };
  };

  return {
    async createLink({ reference, amount, description, expiresAt }) {
      const seconds = Math.round((expiresAt.getTime() - Date.now()) / 1000);
      const { redirectUrl } = await call(payReply, 'POST', '/checkout/v2/pay', {
        merchantOrderId: reference,
        amount,
        expireAfter: Math.min(EXPIRY.most, Math.max(EXPIRY.least, seconds)),
        // Not shown to the payer, but helps the clinic find the bill in PhonePe's dashboard.
        metaInfo: { udf1: description },
        paymentFlow: { type: 'PG_CHECKOUT', merchantUrls: { redirectUrl: returnUrl } },
      });
      return { id: reference, url: redirectUrl };
    },
    async findLink(id): Promise<LinkState> {
      const order = await call(orderReply, 'GET', `/checkout/v2/order/${encodeURIComponent(id)}/status?details=false`);
      if (order.state === 'COMPLETED') {
        const payment = order.paymentDetails?.find((one) => one.state === 'COMPLETED');
        return { status: 'paid', paymentId: id, amount: order.amount, paidAt: new Date(payment?.timestamp ?? Date.now()) };
      }
      const isOver = order.state === 'FAILED' || (order.expireAt !== undefined && order.expireAt < Date.now());
      return { status: isOver ? 'closed' : 'open' };
    },
    async cancelLink() {
      // PhonePe has no way to close a page early. It closes by itself.
    },
    async refund({ paymentId, amount, key, isRetry }) {
      // PhonePe does not promise that the same refund sent twice pays back once, so an earlier try is looked up first.
      // Without a clear answer nothing is sent, because the money may already be on its way.
      if (isRetry) {
        try {
          return await findRefund(key);
        } catch (error) {
          if (!(error instanceof GatewayError && error.isFinal)) throw error;
        }
      }
      const body = { merchantRefundId: key, originalMerchantOrderId: paymentId, amount };
      const reply = await call(refundReply, 'POST', '/payments/v2/refund', body);
      return { id: key, status: REFUND_STATES[reply.state] };
    },
    findRefund,
  };
}
