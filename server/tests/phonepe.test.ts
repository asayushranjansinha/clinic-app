// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { loadConfig } from '../src/config.ts';
import { GatewayError } from '../src/payment-gateways/gateway.ts';
import { phonePeGateway } from '../src/payment-gateways/phonepe.ts';

const SANDBOX = 'https://api-preprod.phonepe.com/apis/pg-sandbox';

interface Sent {
  method: string;
  url: string;
  authorization: string | undefined;
  body: any;
}
type Answer = [status: number, reply: unknown];

/** Answers with the given replies in turn, after signing in. Remembers everything but the sign-ins. */
function phonePe(...answers: Answer[]) {
  const sent: Sent[] = [];
  const signIns: URLSearchParams[] = [];
  let refusesKeys = false;
  const request = (async (url: string, init: RequestInit) => {
    if (url.endsWith('/v1/oauth/token')) {
      assert.equal((init.headers as Record<string, string>)['content-type'], 'application/x-www-form-urlencoded');
      signIns.push(new URLSearchParams(init.body as string));
      if (refusesKeys) return Response.json({ code: 'BAD', message: 'Wrong keys' }, { status: 400 });
      return Response.json({ access_token: `token-${signIns.length}`, expires_at: Math.floor(Date.now() / 1000) + 3600 });
    }
    const { authorization } = init.headers as Record<string, string>;
    sent.push({ method: init.method!, url, authorization, body: init.body && JSON.parse(String(init.body)) });
    const [status, reply] = answers.shift()!;
    return status === 204 ? new Response(null, { status }) : Response.json(reply, { status });
  }) as typeof fetch;
  const settings = { clientId: 'client', clientSecret: 'secret', clientVersion: '1', isLive: false, returnUrl: 'https://clinic.test/back' };
  return { sent, signIns, gateway: phonePeGateway(settings, request), refuseKeys: () => (refusesKeys = true) };
}
const isGatewayError = (isFinal: boolean) => (error: unknown) => error instanceof GatewayError && error.isFinal === isFinal;
const newLink = () => ({ reference: 'our-id', amount: 50000, description: 'Clinic bill 1', expiresAt: new Date(Date.now() + 1_200_000) });

test('a PhonePe page is made in the sandbox for the exact amount', async () => {
  const { sent, signIns, gateway } = phonePe([200, { orderId: 'OMO1', state: 'PENDING', redirectUrl: 'https://pay.test/1' }]);
  assert.deepEqual(await gateway.createLink(newLink()), { id: 'our-id', url: 'https://pay.test/1' });
  assert.equal(signIns[0]!.get('grant_type'), 'client_credentials');
  const [{ method, url, authorization, body }] = sent as [Sent];
  assert.deepEqual([method, url, authorization], ['POST', `${SANDBOX}/checkout/v2/pay`, 'O-Bearer token-1']);
  assert.deepEqual([body.merchantOrderId, body.amount, body.expireAfter], ['our-id', 50000, 1200]);
  assert.equal(body.paymentFlow.merchantUrls.redirectUrl, 'https://clinic.test/back');
});

test('PhonePe’s order states are understood', async () => {
  const stateOf = (reply: object) => phonePe([200, { amount: 50000, ...reply }]).gateway.findLink('our-id');
  const later = Date.now() + 60_000;
  assert.deepEqual(await stateOf({ state: 'PENDING', expireAt: later }), { status: 'open' });
  assert.deepEqual(await stateOf({ state: 'PENDING', expireAt: Date.now() - 1 }), { status: 'closed' });
  assert.deepEqual(await stateOf({ state: 'FAILED', expireAt: later }), { status: 'closed' });
  const paymentDetails = [{ state: 'COMPLETED', timestamp: 1798712400000 }];
  assert.deepEqual(await stateOf({ state: 'COMPLETED', paymentDetails }), {
    status: 'paid',
    paymentId: 'our-id',
    amount: 50000,
    paidAt: new Date(1798712400000),
  });
});

test('one sign-in serves many requests, and is renewed when PhonePe ends it', async () => {
  const pending: Answer = [200, { state: 'PENDING', amount: 1 }];
  const { sent, signIns, gateway } = phonePe(pending, pending, [401, { message: 'Expired' }], pending);
  for (let i = 0; i < 3; i += 1) await gateway.findLink('our-id');
  assert.equal(signIns.length, 2);
  assert.equal(sent.at(-1)!.authorization, 'O-Bearer token-2');
});

test('a refund PhonePe already knows is not sent again', async () => {
  const refund = { paymentId: 'our-id', amount: 20000, key: 'refund-1' };
  const known: Answer = [200, { refundId: 'OMR1', amount: 20000, state: 'PENDING' }];
  const first = phonePe(known);
  assert.deepEqual(await first.gateway.refund({ ...refund, isRetry: false }), { id: 'refund-1', status: 'pending' });
  assert.deepEqual(first.sent[0]!.body, { merchantRefundId: 'refund-1', originalMerchantOrderId: 'our-id', amount: 20000 });

  const again = phonePe([200, { state: 'COMPLETED' }]);
  assert.deepEqual(await again.gateway.refund({ ...refund, isRetry: true }), { id: 'refund-1', status: 'done' });
  assert.deepEqual(again.sent.map(({ method }) => method), ['GET']);

  const neverArrived = phonePe([204, null], known);
  await neverArrived.gateway.refund({ ...refund, isRetry: true });
  assert.deepEqual(neverArrived.sent.map(({ method }) => method), ['GET', 'POST']);

  // When the lookup itself fails, nothing is sent: the refund may already be on its way.
  const unsure = phonePe([500, {}]);
  await assert.rejects(unsure.gateway.refund({ ...refund, isRetry: true }), isGatewayError(false));
  assert.equal(unsure.sent.length, 1);
});

test('wrong keys never count as an answer about a payment', async () => {
  const { gateway, refuseKeys } = phonePe();
  refuseKeys();
  await assert.rejects(gateway.findLink('our-id'), isGatewayError(false));
});

test('a clinic uses one provider, and real PhonePe payments need a public address', () => {
  const base = { DATABASE_URL: 'postgres://localhost/x', SERVER_SECRET: 'x'.repeat(32) };
  const phonepe = { PHONEPE_CLIENT_ID: 'a', PHONEPE_CLIENT_SECRET: 'b' };
  assert.equal(loadConfig({ ...base, ...phonepe }).PHONEPE_LIVE, false);
  assert.throws(() => loadConfig({ ...base, ...phonepe, RAZORPAY_KEY_ID: 'rzp_test_1' }), /not both/);
  assert.throws(() => loadConfig({ ...base, ...phonepe, PHONEPE_LIVE: 'true' }), /PUBLIC_URL/);
  assert.equal(loadConfig({ ...base, PUBLIC_URL: 'https://app.clinic.in/' }).PUBLIC_URL, 'https://app.clinic.in');
});
