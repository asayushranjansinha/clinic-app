// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { uuidv7 } from '@clinic/shared';
import { createClinic, PASSWORD, type TestClinic } from './clinic.ts';

let clinic: TestClinic;
let owner: string;
let reception: string;

before(async () => {
  clinic = await createClinic();
  await clinic.addUser('+919877000001', { isOwner: true });
  await clinic.addUser('+919877000002', { isReception: true });
  owner = (await clinic.signIn('+919877000001')).accessToken;
  reception = (await clinic.signIn('+919877000002')).accessToken;
});
after(() => clinic.close());

const run = (type: string, input: object, token = owner) =>
  clinic.call('POST', '/v1/operations', { token, body: { id: uuidv7(), type, input } });
const services = async (): Promise<any[]> => (await clinic.call('GET', '/v1/services', { token: reception })).body.services;
const settings = async () => (await clinic.call('GET', '/v1/clinic/settings', { token: owner })).body;
const details = (changes: object = {}) => ({
  title: 'Home visit',
  price: 90000,
  sessions: 1,
  gapDays: null,
  chartKind: 'none',
  ...changes,
});

test('reception reads the price list, and only the owner changes it or sees the settings', async () => {
  assert.ok((await services()).length > 0);
  const input = { id: uuidv7(), specialty: 'general', details: details() };
  assert.equal((await run('add_service', input, reception)).status, 403);
  assert.equal((await clinic.call('GET', '/v1/clinic/settings', { token: reception })).status, 403);
});

test('a service is added once per name, and its price can change', async () => {
  const id = uuidv7();
  assert.equal((await run('add_service', { id, specialty: 'general', details: details() })).status, 200);
  assert.equal((await run('add_service', { id: uuidv7(), specialty: 'general', details: details() })).status, 409);
  assert.equal((await run('add_service', { id: uuidv7(), specialty: 'eyes', details: details() })).status, 400);

  const changed = { id, version: 1, active: false, details: details({ price: 95000 }) };
  assert.equal((await run('update_service', changed)).status, 200);
  assert.equal((await run('update_service', changed)).status, 409);
  const saved = (await services()).find((one) => one.id === id);
  assert.deepEqual([saved.price, saved.active], [95000, false]);
});

test('the clinic saves its details, but not over someone else’s change', async () => {
  const { version } = await settings();
  const change = { version, details: { name: 'New name', phone: '9800000009', address: '', upiId: 'clinic@upi', changeNoticeHours: 4 } };
  assert.equal((await run('update_clinic', change)).status, 200);
  assert.equal((await run('update_clinic', change)).status, 409);
  assert.equal((await settings()).upiId, 'clinic@upi');
  assert.equal((await settings()).changeNoticeHours, 4);
  const publicly = (await clinic.call('GET', '/v1/clinic')).body;
  assert.equal(publicly.name, 'New name');
  assert.equal(publicly.upiId, undefined);
  const wrong = { version: version + 1, details: { ...change.details, upiId: 'not an id' } };
  assert.equal((await run('update_clinic', wrong)).status, 400);
});

test('a specialty leaves only when no doctor needs it, and returns with its services', async () => {
  const setTo = async (specialties: string[]) => run('set_specialties', { version: (await settings()).version, specialties });
  const dentist = { name: 'Dr. Dev', isOwner: false, isDoctor: true, isReception: false, specialty: 'dental', registrationNo: 'D-1' };
  const id = uuidv7();
  const add = { id, phone: '9877000010', password: PASSWORD, profile: dentist };
  assert.equal((await run('add_staff', add)).status, 200);

  const refused = await setTo(['general']);
  assert.equal(refused.status, 409);
  assert.match(JSON.stringify(refused.body), /Dr\. Dev/);
  assert.equal((await setTo([])).status, 400);
  assert.equal((await setTo(['general', 'magic'])).status, 400);

  assert.equal((await run('update_staff', { id, version: 1, active: false, profile: dentist })).status, 200);
  assert.equal((await setTo(['general'])).status, 200);
  assert.ok((await services()).every((one) => one.specialty === 'general'));
  // Nobody can join or return to a specialty the clinic does not offer.
  assert.equal((await run('update_staff', { id, version: 2, active: true, profile: dentist })).status, 400);
  assert.equal((await run('add_staff', { ...add, id: uuidv7(), phone: '9877000011' })).status, 400);

  assert.equal((await setTo(['general', 'dental'])).status, 200);
  assert.ok((await services()).some((one) => one.title === 'Root canal'));
  assert.equal((await run('update_staff', { id, version: 2, active: true, profile: dentist })).status, 200);
});
