// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { razorpayGateway } from '../src/payment-gateways/razorpay.ts';
import { GatewayError } from '../src/payment-gateways/gateway.ts';

interface Sent {
  url: string;
  method: string;
  headers: Record<string, string>;
  body: any;
}

/** Answers every request the same way and remembers what was asked. */
function gatewayThat(status: number, reply: unknown) {
  const sent: Sent[] = [];
  const request = (async (url: string, init: RequestInit) => {
    sent.push({ url, method: init.method!, headers: init.headers as Record<string, string>, body: init.body && JSON.parse(String(init.body)) });
    return Response.json(reply, { status });
  }) as typeof fetch;
  return { sent, gateway: razorpayGateway({ keyId: 'rzp_test_1', keySecret: 'secret' }, request) };
}
const link = (changes: object) => ({ id: 'plink_1', short_url: 'https://rzp.io/i/1', status: 'created', payments: null, ...changes });
const isGatewayError = (isFinal: boolean) => (error: unknown) => error instanceof GatewayError && error.isFinal === isFinal;

test('a payment page is made for the exact amount, without messages from Razorpay', async () => {
  const { sent, gateway } = gatewayThat(200, link({}));
  const expiresAt = new Date('2026-12-31T10:20:00.900Z');
  const made = await gateway.createLink({ reference: 'our-id', amount: 50000, description: 'Clinic bill 1', expiresAt });
  assert.deepEqual(made, { id: 'plink_1', url: 'https://rzp.io/i/1' });
  const [{ url, method, headers, body }] = sent as [Sent];
  assert.deepEqual([method, url], ['POST', 'https://api.razorpay.com/v1/payment_links/']);
  assert.equal(headers.authorization, `Basic ${Buffer.from('rzp_test_1:secret').toString('base64')}`);
  assert.deepEqual([body.amount, body.currency, body.accept_partial, body.reference_id], [50000, 'INR', false, 'our-id']);
  assert.equal(body.expire_by, 1798712400);
  assert.deepEqual(body.notify, { sms: false, email: false });
});

test('a page counts as paid only with a payment behind it', async () => {
  const stateOf = (changes: object) => gatewayThat(200, link(changes)).gateway.findLink('plink_1');
  assert.deepEqual(await stateOf({}), { status: 'open' });
  assert.deepEqual(await stateOf({ status: 'expired' }), { status: 'closed' });
  assert.deepEqual(await stateOf({ status: 'cancelled' }), { status: 'closed' });
  assert.deepEqual(await stateOf({ status: 'paid' }), { status: 'open' });
  const payments = [{ payment_id: 'pay_1', amount: '50000', created_at: 1798712400 }];
  assert.deepEqual(await stateOf({ status: 'paid', payments }), {
    status: 'paid',
    paymentId: 'pay_1',
    amount: 50000,
    paidAt: new Date(1798712400 * 1000),
  });
});

test('a refund carries a key, so asking twice pays back once', async () => {
  const { sent, gateway } = gatewayThat(200, { id: 'rfnd_1', status: 'processed' });
  const refund = await gateway.refund({ paymentId: 'pay_1', amount: 20000, key: 'our-refund-id', isRetry: false });
  assert.deepEqual(refund, { id: 'rfnd_1', status: 'done' });
  assert.equal(sent[0]!.url, 'https://api.razorpay.com/v1/payments/pay_1/refund');
  assert.equal(sent[0]!.headers['X-Refund-Idempotency'], 'our-refund-id');
  assert.equal(sent[0]!.body.amount, 20000);
});

test('only a clear refusal is final', async () => {
  const failWith = (status: number, reply: unknown = { error: { description: 'No' } }) => gatewayThat(status, reply).gateway.findLink('plink_1');
  await assert.rejects(failWith(400), isGatewayError(true));
  for (const status of [401, 409, 429, 500, 502]) await assert.rejects(failWith(status), isGatewayError(false));
  await assert.rejects(failWith(200, { surprise: true }), isGatewayError(false));
  const offline = razorpayGateway({ keyId: 'rzp_test_1', keySecret: 's' }, () => Promise.reject(new TypeError('fetch failed')));
  await assert.rejects(offline.findLink('plink_1'), isGatewayError(false));
});
