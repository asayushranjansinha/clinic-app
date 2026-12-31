// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import assert from 'node:assert/strict';
import { after, before, beforeEach, test } from 'node:test';
import { SPECIALTIES } from '@clinic/shared';
import { openClinic } from '../src/setups/open-clinic.ts';
import { createClinic, type TestClinic } from './clinic.ts';

const SETTINGS = {
  CLINIC_NAME: 'Lake Clinic',
  CLINIC_PHONE: '98000 00000',
  OWNER_NAME: 'Dr. Test Owner',
  OWNER_PHONE: '9844000001',
  OWNER_PASSWORD: 'a long password',
};
const count = async (table: string) => (await clinic.pool.query(`SELECT count(*) AS n FROM ${table}`)).rows[0].n;

let clinic: TestClinic;
before(async () => {
  clinic = await createClinic();
});
after(() => clinic.close());
beforeEach(async () => {
  await clinic.emptyDatabase();
});

test('a new clinic starts with its owner and nobody else', async () => {
  assert.equal(await openClinic(clinic.pool, SETTINGS, false), 'opened');
  assert.deepEqual([await count('users'), await count('patients'), await count('appointments')], [1, 0, 0]);
  const { name, phone, specialties } = (await clinic.call('GET', '/v1/clinic')).body;
  assert.deepEqual([name, phone, specialties.length], ['Lake Clinic', '+919800000000', Object.keys(SPECIALTIES).length]);

  const body = { phone: '+919844000001', password: SETTINGS.OWNER_PASSWORD, deviceName: 'Test phone' };
  assert.equal((await clinic.call('POST', '/v1/auth/login', { body })).body.step, 'code');
});

test('starting again changes nothing, even with other settings or none', async () => {
  await openClinic(clinic.pool, SETTINGS, false);
  assert.equal(await openClinic(clinic.pool, { ...SETTINGS, CLINIC_NAME: 'Other', OWNER_PHONE: '9844000002' }, false), 'exists');
  assert.equal(await openClinic(clinic.pool, {}, false), 'exists');
  assert.equal(await count('users'), 1);
  assert.equal((await clinic.call('GET', '/v1/clinic')).body.name, 'Lake Clinic');
});

test('two servers starting together open one clinic', async () => {
  const outcomes = await Promise.all([1, 2].map(() => openClinic(clinic.pool, SETTINGS, false)));
  assert.deepEqual(outcomes.sort(), ['exists', 'opened']);
  assert.equal(await count('users'), 1);
});

test('missing or weak settings open nothing', async () => {
  await assert.rejects(openClinic(clinic.pool, { ...SETTINGS, OWNER_PASSWORD: 'short' }, false), /at least 10 characters/);
  await assert.rejects(openClinic(clinic.pool, { ...SETTINGS, CLINIC_PHONE: undefined }, false), /CLINIC_PHONE/);
  assert.equal(await count('clinic_settings'), 0);
});
