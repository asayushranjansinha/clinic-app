// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { createClinic, PASSWORD, type TestClinic } from './clinic.ts';

let clinic: TestClinic;
before(async () => void (clinic = await createClinic()));
after(() => clinic.close());

const DEVICE = { deviceName: 'Test phone' };
const login = (body: object) => clinic.call('POST', '/v1/auth/login', { body: { ...DEVICE, ...body } });
const refresh = (refreshToken: string) => clinic.call('POST', '/v1/auth/refresh', { body: { refreshToken } });

test('staff sign in with a password; wrong and unknown look the same', async () => {
  await clinic.addUser('+919811000001', { isReception: true });
  const ok = await login({ phone: '98110 00001', password: PASSWORD });
  assert.equal(ok.body.step, 'done');
  assert.equal(ok.body.session.user.isReception, true);

  const wrong = await login({ phone: '9811000001', password: 'not it at all' });
  const unknown = await login({ phone: '9811999999', password: PASSWORD });
  assert.equal(wrong.status, 401);
  assert.deepEqual(wrong.body, unknown.body);
});

test('an owner needs the code as well, and a patient code will not do', async () => {
  const phone = '+919811000002';
  await clinic.addUser(phone, { isOwner: true });
  await clinic.call('POST', '/v1/patient-auth/code', { body: { phone }, ip: '10.0.0.2' });
  const patientCode = clinic.sent.at(-1)!.code;
  assert.equal((await login({ phone, password: PASSWORD, code: patientCode })).body.error.code, 'wrong_code');

  await clinic.pool.query("UPDATE login_codes SET created_at = now() - interval '5 minutes' WHERE phone = $1", [phone]);
  const first = await login({ phone, password: PASSWORD });
  assert.equal(first.body.step, 'code');
  assert.equal(first.body.tokens, undefined);
  assert.equal((await login({ phone, password: PASSWORD, code: clinic.sent.at(-1)!.code })).body.step, 'done');
});

test('ten wrong passwords block that number, even with the right one', async () => {
  await clinic.addUser('+919811000003', { isDoctor: true });
  for (let i = 0; i < 10; i++) await login({ phone: '9811000003', password: 'wrong password' });
  assert.equal((await login({ phone: '9811000003', password: PASSWORD })).status, 429);
});

test('a patient code opens only the patient side, even for a doctor', async () => {
  const phone = '+919811000004';
  await clinic.addUser(phone, { isOwner: true, isDoctor: true });
  await clinic.call('POST', '/v1/patient-auth/code', { body: { phone }, ip: '10.0.0.4' });
  const verified = await clinic.call('POST', '/v1/patient-auth/verify', {
    body: { ...DEVICE, phone, code: clinic.sent.at(-1)!.code },
  });
  assert.equal(verified.body.session.audience, 'patient');
  const token = verified.body.tokens.accessToken;
  assert.equal((await clinic.call('GET', '/v1/staff', { token })).status, 403);
});

test('a code works once', async () => {
  const phone = '+919811000005';
  await clinic.call('POST', '/v1/patient-auth/code', { body: { phone }, ip: '10.0.0.5' });
  const body = { ...DEVICE, phone, code: clinic.sent.at(-1)!.code };
  assert.equal((await clinic.call('POST', '/v1/patient-auth/verify', { body })).status, 200);
  assert.equal((await clinic.call('POST', '/v1/patient-auth/verify', { body })).status, 401);
});

test('a refresh token survives one lost reply, but a stolen old one ends the session', async () => {
  await clinic.addUser('+919811000006', { isReception: true });
  const first = await clinic.signIn('+919811000006');
  const second = await refresh(first.refreshToken);
  assert.equal(second.status, 200);
  const retried = await refresh(first.refreshToken); // the phone never saw `second`
  assert.equal(retried.status, 200);

  const deviceId = first.refreshToken.split('.')[0];
  await clinic.pool.query("UPDATE devices SET rotated_at = now() - interval '5 minutes' WHERE id = $1", [deviceId]);
  assert.equal((await refresh(first.refreshToken)).status, 401);
  assert.equal((await refresh(retried.body.tokens.refreshToken)).status, 401);
});

test('signing out stops the access token at once', async () => {
  await clinic.addUser('+919811000007', { isReception: true });
  const { accessToken: token } = await clinic.signIn('+919811000007');
  assert.equal((await clinic.call('GET', '/v1/auth/session', { token })).status, 200);
  await clinic.call('POST', '/v1/auth/logout', { token });
  assert.equal((await clinic.call('GET', '/v1/auth/session', { token })).status, 401);
});

test('private routes refuse missing and made-up tokens', async () => {
  assert.equal((await clinic.call('GET', '/v1/staff')).status, 401);
  assert.equal((await clinic.call('GET', '/v1/staff', { token: 'nonsense' })).status, 401);
});
