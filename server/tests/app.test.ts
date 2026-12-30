// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { createClinic, type TestClinic } from './clinic.ts';

let clinic: TestClinic;
before(async () => void (clinic = await createClinic()));
after(() => clinic.close());

test('private routes refuse anyone who is not signed in', async () => {
  for (const [method, url] of [
    ['GET', '/v1/staff'],
    ['GET', '/v1/audit'],
    ['GET', '/v1/auth/session'],
    ['POST', '/v1/auth/logout'],
    ['POST', '/v1/operations'],
    ['POST', '/v1/legal/accept'],
  ] as const) {
    assert.equal((await clinic.call(method, url)).status, 401, `${method} ${url}`);
  }
});

test('unknown addresses and bad input use the same error shape', async () => {
  const unknown = await clinic.call('GET', '/v1/nothing');
  assert.equal(unknown.status, 404);
  assert.equal(unknown.body.error.code, 'not_found');

  const badPhone = await clinic.call('POST', '/v1/patient-auth/code', { body: { phone: '123' } });
  assert.equal(badPhone.status, 400);
  assert.deepEqual(badPhone.body.error, {
    code: 'invalid_input',
    message: 'Enter a 10-digit Indian mobile number.',
  });
});

test('replies carry safe headers, and the API page is absent outside development', async () => {
  const { headers } = await clinic.app.inject('/v1/clinic');
  assert.equal(headers['x-content-type-options'], 'nosniff');
  assert.match(String(headers['content-security-policy']), /default-src 'none'/);
  assert.equal((await clinic.call('GET', '/docs')).status, 404);
});
