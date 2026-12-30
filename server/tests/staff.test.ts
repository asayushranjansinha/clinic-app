// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { uuidv7 } from '@clinic/shared';
import { createClinic, PASSWORD, type TestClinic } from './clinic.ts';

let clinic: TestClinic;
let ownerId: string;
let owner: string;
let reception: string;

before(async () => {
  clinic = await createClinic();
  ownerId = await clinic.addUser('+919855000001', { isOwner: true });
  await clinic.addUser('+919855000002', { isReception: true });
  owner = (await clinic.signIn('+919855000001')).accessToken;
  reception = (await clinic.signIn('+919855000002')).accessToken;
});
after(() => clinic.close());

const run = (token: string, type: string, input: object, id = uuidv7()) =>
  clinic.call('POST', '/v1/operations', { token, body: { id, type, input } });

const profile = (changes: object = {}) => ({
  name: 'New Person',
  isOwner: false,
  isDoctor: false,
  isReception: true,
  ...changes,
});
const newStaff = (phone: string) => ({ id: uuidv7(), phone, password: PASSWORD, profile: profile() });

test('only the owner manages staff and reads the log', async () => {
  assert.equal((await run(reception, 'add_staff', newStaff('9855000010'))).status, 403);
  assert.equal((await clinic.call('GET', '/v1/staff', { token: reception })).status, 403);
  assert.equal((await clinic.call('GET', '/v1/audit', { token: reception })).status, 403);
  assert.equal((await clinic.call('GET', '/v1/audit', { token: owner })).status, 200);
});

test('a retried request saves once and returns the same answer', async () => {
  const id = uuidv7();
  const input = newStaff('9855000011');
  const replies = await Promise.all([1, 2, 3].map(() => run(owner, 'add_staff', input, id)));
  for (const reply of replies) assert.deepEqual(reply.body, { result: { id: input.id } });
  const { rows } = await clinic.pool.query('SELECT count(*)::int AS n FROM audit_log WHERE entity_id = $1', [input.id]);
  assert.equal(rows[0].n, 1);
});

test('a new staff member can sign in, and a phone number is used once', async () => {
  assert.equal((await run(owner, 'add_staff', newStaff('9855000012'))).status, 200);
  await clinic.signIn('+919855000012');
  assert.equal((await run(owner, 'add_staff', newStaff('9855000012'))).status, 409);
});

test('a patient who joins the staff keeps one login', async () => {
  const patientId = await clinic.addUser('+919855000013');
  const added = await run(owner, 'add_staff', newStaff('9855000013'));
  assert.equal(added.body.result.id, patientId);
});

test('a doctor needs a specialty and registration number', async () => {
  const input = { ...newStaff('9855000014'), profile: profile({ isDoctor: true }) };
  assert.equal((await run(owner, 'add_staff', input)).status, 400);
});

test('an out-of-date edit is refused', async () => {
  const id = await clinic.addUser('+919855000015', { isReception: true });
  const edit = { id, version: 1, active: true, profile: profile({ name: 'First edit' }) };
  assert.equal((await run(owner, 'update_staff', edit)).status, 200);
  assert.equal((await run(owner, 'update_staff', edit)).status, 409);
});

test('switching someone off signs them out at once', async () => {
  const id = await clinic.addUser('+919855000016', { isReception: true });
  const { accessToken } = await clinic.signIn('+919855000016');
  await run(owner, 'update_staff', { id, version: 1, active: false, profile: profile() });
  assert.equal((await clinic.call('GET', '/v1/auth/session', { token: accessToken })).status, 401);
});

test('the last owner cannot be removed', async () => {
  const demote = { id: ownerId, version: 1, active: true, profile: profile() };
  assert.equal((await run(owner, 'update_staff', demote)).status, 409);
  assert.equal((await clinic.call('GET', '/v1/staff', { token: owner })).status, 200);
});

test('a lost phone can be signed out', async () => {
  const id = await clinic.addUser('+919855000017', { isReception: true });
  const { accessToken } = await clinic.signIn('+919855000017');
  const { staff } = (await clinic.call('GET', '/v1/staff', { token: owner })).body;
  const [device] = staff.find((person: { id: string }) => person.id === id).devices;
  assert.equal((await run(owner, 'sign_out_device', { deviceId: device.id })).status, 200);
  assert.equal((await clinic.call('GET', '/v1/auth/session', { token: accessToken })).status, 401);
});

test('the log names who was changed, for a person and for their phone', async () => {
  const id = await clinic.addUser('+919855000018', { isReception: true });
  await clinic.signIn('+919855000018');
  const { staff } = (await clinic.call('GET', '/v1/staff', { token: owner })).body;
  const [device] = staff.find((person: { id: string }) => person.id === id).devices;
  const renamed = profile({ name: 'Meera Das' });
  await run(owner, 'sign_out_device', { deviceId: device.id });
  await run(owner, 'update_staff', { id, version: 1, active: true, profile: renamed });
  await run(owner, 'update_staff', { id, version: 2, active: false, profile: renamed });

  const { entries } = (await clinic.call('GET', '/v1/audit?limit=3', { token: owner })).body;
  assert.deepEqual(
    entries.map((entry: { action: string; aboutName: string }) => [entry.action, entry.aboutName]),
    [
      ['staff.switched_off', 'Meera Das'],
      ['staff.updated', 'Meera Das'],
      ['device.signed_out', 'Meera Das'],
    ],
  );
});

test('the log holds no password and the server cannot rewrite it', async () => {
  const { rows } = await clinic.pool.query("SELECT count(*)::int AS n FROM audit_log WHERE concat(before, after) ~ 'argon2|password'");
  assert.equal(rows[0].n, 0);
  await assert.rejects(clinic.pool.query("UPDATE audit_log SET action = 'x'"), /permission denied/);
  await assert.rejects(clinic.pool.query('DELETE FROM audit_log'), /permission denied/);
});
