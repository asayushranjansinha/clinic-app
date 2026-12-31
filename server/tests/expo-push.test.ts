// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expoSender } from '../src/push/expo.ts';
import type { OutgoingPush } from '../src/push/sender.ts';

const message = (index = 0): OutgoingPush => ({
  id: `id-${index}`,
  token: `ExponentPushToken[${index}]`,
  title: 'Test Clinic',
  body: 'Your turn is near.',
  link: '/my/visits/1',
  expiresAt: new Date(Date.now() + 60_000),
});
const answering = (body: unknown, status = 200) => async () => Response.json(body, { status });
const problem = (error: string) => ({ status: 'error', message: '"ExponentPushToken[0]" is wrong', details: { error } });

test('each message gets its own result, in order', async () => {
  const data = [{ status: 'ok', id: 'ticket-1' }, problem('DeviceNotRegistered'), problem('MessageTooBig')];
  assert.deepEqual(await expoSender(undefined, answering({ data })).send([0, 1, 2].map(message)), [
    { outcome: 'sent', ticketId: 'ticket-1' },
    { outcome: 'gone' },
    { outcome: 'refused', retry: false, error: 'MessageTooBig' },
  ]);
});

test('it sends what Expo asks for, at most 100 at a time', async () => {
  const requests: { url: string; headers: Record<string, string>; body: any[] }[] = [];
  const sender = expoSender('secret', async (url, init) => {
    const body = JSON.parse(String(init?.body));
    requests.push({ url: String(url), headers: init?.headers as Record<string, string>, body });
    return Response.json({ data: body.map(() => ({ status: 'ok', id: 'x' })) });
  });
  assert.equal((await sender.send(Array.from({ length: 150 }, (_, index) => message(index)))).length, 150);
  assert.deepEqual(requests.map(({ body }) => body.length), [100, 50]);
  const { url, headers, body } = requests[0]!;
  assert.equal(url, 'https://exp.host/--/api/v2/push/send');
  assert.equal(headers.authorization, 'Bearer secret');
  const { ttl, ...rest } = body[0];
  assert.ok(ttl > 50 && ttl <= 60);
  assert.deepEqual(rest, {
    to: 'ExponentPushToken[0]',
    title: 'Test Clinic',
    body: 'Your turn is near.',
    data: { url: '/my/visits/1' },
    sound: 'default',
    priority: 'high',
    collapseId: 'id-0',
  });
});

test('limits and outages are worth another try, a wrong request is not, and silence stays open', async () => {
  const outcome = async (request: typeof fetch) => (await expoSender(undefined, request).send([message()]))[0];
  assert.deepEqual(await outcome(answering({}, 429)), { outcome: 'refused', retry: true, error: 'Expo answered 429' });
  assert.deepEqual(await outcome(answering({}, 503)), { outcome: 'refused', retry: true, error: 'Expo answered 503' });
  assert.deepEqual(await outcome(answering({}, 400)), { outcome: 'refused', retry: false, error: 'Expo answered 400' });
  assert.deepEqual(await outcome(async () => Promise.reject(new Error('timeout'))), { outcome: 'unknown' });
  assert.deepEqual(await outcome(answering({ data: [] })), { outcome: 'unknown' });
});

test('receipts tell which phones are gone', async () => {
  const data = { a: { status: 'ok' }, b: problem('DeviceNotRegistered'), c: problem('InvalidCredentials') };
  assert.deepEqual(await expoSender(undefined, answering({ data })).findReceipts(['a', 'b', 'c', 'd']), [
    { ticketId: 'a', gone: false, error: null },
    { ticketId: 'b', gone: true, error: null },
    { ticketId: 'c', gone: false, error: 'InvalidCredentials' },
  ]);
});
