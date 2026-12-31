// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { buildApp } from '../src/app.ts';
import { loadConfig } from '../src/config.ts';
import { createClinic, PASSWORD, type TestClinic } from './clinic.ts';

const CODE = '246810';
const DEVICE = { deviceName: 'Test phone' };
const BASE = { DATABASE_URL: process.env.DATABASE_URL, SERVER_SECRET: 'x'.repeat(32) };
const DEMO = { ...BASE, NODE_ENV: 'demo', INVITE_CODE: CODE };

let demo: TestClinic;
let real: TestClinic;
before(async () => {
  [demo, real] = await Promise.all([createClinic({ NODE_ENV: 'demo', INVITE_CODE: CODE }), createClinic()]);
});
after(() => Promise.all([demo.close(), real.close()]));

const verify = (clinic: TestClinic, phone: string, code: string) =>
  clinic.call('POST', '/v1/patient-auth/verify', { body: { ...DEVICE, phone, code } });

test('the invite code signs patients in again and again, and nothing is sent', async () => {
  const phone = '+919822000001';
  for (let i = 0; i < 7; i++) {
    assert.equal((await demo.call('POST', '/v1/patient-auth/code', { body: { phone } })).status, 200);
    assert.equal((await verify(demo, phone, CODE)).body.session.audience, 'patient');
  }
  assert.equal(demo.sent.length, 0);
});

test('an owner still needs the password as well', async () => {
  const phone = '+919822000002';
  await demo.addUser(phone, { isOwner: true });
  const login = (body: object) => demo.call('POST', '/v1/auth/login', { body: { ...DEVICE, phone, ...body } });
  assert.equal((await login({ password: 'wrong password', code: CODE })).status, 401);
  assert.equal((await login({ password: PASSWORD })).body.step, 'code');
  assert.equal((await login({ password: PASSWORD, code: CODE })).body.step, 'done');
});

test('guessing the invite code is stopped', async () => {
  const phone = '+919822000003';
  for (let i = 0; i < 10; i++) assert.equal((await verify(demo, phone, '000000')).body.error.code, 'wrong_code');
  assert.equal((await verify(demo, phone, CODE)).status, 429);
});

test('guessing with many numbers is stopped for everyone', async () => {
  const guessed = await createClinic({ NODE_ENV: 'demo', INVITE_CODE: CODE });
  try {
    for (let i = 0; i < 100; i++) await verify(guessed, `+9198330${String(i).padStart(5, '0')}`, '000000');
    assert.equal((await verify(guessed, '+919822000005', CODE)).status, 429);
  } finally {
    await guessed.close();
  }
});

test('a real clinic does not accept the invite code', async () => {
  const phone = '+919822000004';
  await real.call('POST', '/v1/patient-auth/code', { body: { phone } });
  if (real.sent.at(-1)!.code !== CODE) assert.equal((await verify(real, phone, CODE)).body.error.code, 'wrong_code');
});

test('only a demo server may have an invite code', () => {
  assert.equal(loadConfig(DEMO).INVITE_CODE, CODE);
  for (const NODE_ENV of ['production', 'development', 'test']) {
    assert.throws(() => loadConfig({ ...DEMO, NODE_ENV }), /only work together/);
  }
  assert.throws(() => loadConfig({ ...BASE, NODE_ENV: 'demo' }), /only work together/);
});

test('a demo cannot message people or take their money', () => {
  const keys = [{ WHATSAPP_TOKEN: 'key' }, { RAZORPAY_KEY_ID: 'rzp_live_1' }, { PHONEPE_LIVE: 'true', PUBLIC_URL: 'https://a.test' }];
  for (const key of keys) assert.throws(() => loadConfig({ ...DEMO, ...key }), /A demo cannot/);
});

test('a server refuses a database of the other kind, and the mark never changes', async () => {
  const start = (env: NodeJS.ProcessEnv, { pool }: TestClinic) =>
    buildApp({ config: loadConfig(env), pool, sendCode: async () => {} });
  await assert.rejects(start(DEMO, real), /needs a database created as a demo/);
  await assert.rejects(start({ ...BASE, NODE_ENV: 'production' }, demo), /belongs to a demo/);
  await assert.rejects(real.pool.query('UPDATE clinic_settings SET is_demo = true'), /cannot become a demo/);
  await assert.rejects(demo.pool.query('UPDATE clinic_settings SET is_demo = false'), /cannot become a demo/);
});

test('the app can tell a demo from a real clinic', async () => {
  assert.equal((await demo.call('GET', '/v1/clinic')).body.demo, true);
  assert.equal((await real.call('GET', '/v1/clinic')).body.demo, false);
});
