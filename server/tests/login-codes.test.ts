// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import assert from 'node:assert/strict';
import { after, before, beforeEach, test } from 'node:test';
import { createClinic, type TestClinic } from './clinic.ts';

let clinic: TestClinic;
before(async () => void (clinic = await createClinic()));
after(() => clinic.close());
beforeEach(() => clinic.pool.query('DELETE FROM login_codes'));

const PHONE = '+919822000001';
const ask = (phone = PHONE, ip = '10.0.0.1') => clinic.call('POST', '/v1/patient-auth/code', { body: { phone }, ip });
const age = (interval: string) =>
  clinic.pool.query('UPDATE login_codes SET created_at = created_at - $1::interval', [interval]);
const countSent = async (work: () => Promise<unknown>) => {
  const start = clinic.sent.length;
  await work();
  return clinic.sent.length - start;
};

test('resending waits 30 seconds, then 2 minutes, then stops at 3 an hour', async () => {
  assert.equal((await ask()).body.resendAfterSeconds, 30);
  assert.equal(await countSent(() => ask()), 0);

  await age('31 seconds');
  assert.equal((await ask()).body.resendAfterSeconds, 120);
  await age('31 seconds');
  assert.equal(await countSent(() => ask()), 0);
  await age('121 seconds');
  assert.equal((await ask()).status, 200);
  await age('10 minutes');
  assert.equal((await ask()).status, 429);
});

test('asking again after a lost reply leads to the code already sent', async () => {
  await ask();
  const { code } = clinic.sent.at(-1)!;
  await age('10 seconds');
  const again = await ask();
  assert.equal(again.status, 200);
  assert.ok(again.body.resendAfterSeconds > 15 && again.body.resendAfterSeconds <= 20);
  const body = { phone: PHONE, code, deviceName: 'Test phone' };
  assert.equal((await clinic.call('POST', '/v1/patient-auth/verify', { body })).status, 200);

  // The used code is no help to anyone, so now the wait is a refusal.
  assert.equal((await ask()).status, 429);
});

test('a number gets at most 5 codes a day', async () => {
  for (let i = 0; i < 5; i++) {
    assert.equal((await ask()).status, 200);
    await age('2 hours');
  }
  const refused = await ask();
  assert.equal(refused.status, 429);
  assert.ok(refused.body.error.retryAfterSeconds > 13 * 3600);
});

test('tapping resend ten times at once sends one code', async () => {
  assert.equal(await countSent(() => Promise.all(Array.from({ length: 10 }, () => ask()))), 1);
});

test('one address may ask for 20 codes an hour across numbers', async () => {
  const numbers = Array.from({ length: 21 }, (_, i) => `+9198330000${String(i).padStart(2, '0')}`);
  const sent = await countSent(async () => {
    for (const phone of numbers) await ask(phone);
  });
  assert.equal(sent, 20);
});

test('the whole clinic has a daily cap', async () => {
  await clinic.pool.query(`UPDATE clinic_settings SET code_limits = '{"perClinicDay": 2}'`);
  const sent = await countSent(async () => {
    for (let i = 1; i <= 4; i++) await ask(`+91984400000${i}`, `10.1.0.${i}`);
  });
  await clinic.pool.query("UPDATE clinic_settings SET code_limits = '{}'");
  assert.equal(sent, 2);
});

test('a new code cancels the old one, and five wrong tries use a code up', async () => {
  const verify = (code: string) =>
    clinic.call('POST', '/v1/patient-auth/verify', { body: { phone: PHONE, code, deviceName: 'Test phone' } });
  await ask();
  const old = clinic.sent.at(-1)!.code;
  await age('31 seconds');
  await ask();
  const current = clinic.sent.at(-1)!.code;
  if (old !== current) assert.equal((await verify(old)).status, 401);

  const wrong = current === '000000' ? '111111' : '000000';
  for (let i = 0; i < 5; i++) await verify(wrong);
  assert.equal((await verify(current)).status, 401);
});

test('foreign numbers are refused before anything is sent', async () => {
  assert.equal(await countSent(() => ask('+14155550100')), 0);
});

test('only the owner sees how many codes the clinic used', async () => {
  await clinic.addUser('+919822000091', { isOwner: true });
  await clinic.addUser('+919822000092', { isReception: true });
  const owner = (await clinic.signIn('+919822000091')).accessToken;
  const reception = (await clinic.signIn('+919822000092')).accessToken;
  const { status, body } = await clinic.call('GET', '/v1/auth/code-usage', { token: owner });
  const { rows } = await clinic.pool.query("SELECT count(*) FROM login_codes WHERE created_at > now() - interval '1 day'");
  assert.deepEqual([status, body], [200, { sent: rows[0].count, limit: 200 }]);
  assert.equal((await clinic.call('GET', '/v1/auth/code-usage', { token: reception })).status, 403);
});
