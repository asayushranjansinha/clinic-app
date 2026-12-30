// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { uuidv7 } from '@clinic/shared';
import { createClinic, type TestClinic } from './clinic.ts';

let clinic: TestClinic;
let reception: string;
let owner: string;

before(async () => {
  clinic = await createClinic();
  await clinic.addUser('+919877000001', { isReception: true });
  await clinic.addUser('+919877000002', { isOwner: true });
  reception = (await clinic.signIn('+919877000001')).accessToken;
  owner = (await clinic.signIn('+919877000002')).accessToken;
});
after(() => clinic.close());

const run = (type: string, input: object, token = reception) =>
  clinic.call('POST', '/v1/operations', { token, body: { id: uuidv7(), type, input } });
const details = (fullName: string, changes: object = {}) => ({
  fullName,
  phone: null,
  birthYear: null,
  gender: null,
  allergies: [],
  whatsappOk: false,
  ...changes,
});
const add = async (fullName: string, changes: object = {}) => {
  const id = uuidv7();
  const reply = await run('add_patient', { id, details: details(fullName, changes) });
  assert.equal(reply.status, 200, JSON.stringify(reply.body));
  return id;
};
const search = async (text: string): Promise<string[]> => {
  const reply = await clinic.call('POST', '/v1/patients/search', { token: reception, body: { text } });
  return reply.body.patients.map((patient: { fullName: string }) => patient.fullName);
};
const read = (id: string) => clinic.call('GET', `/v1/patients/${id}`, { token: reception });

test('a patient is saved with every detail, and only a name is required', async () => {
  const full = details('Meera Pillai', {
    phone: '098123 45678',
    birthYear: 1984,
    gender: 'female',
    allergies: ['Penicillin'],
    whatsappOk: true,
  });
  const id = await add('Meera Pillai', full);
  assert.deepEqual((await read(id)).body.patient, {
    ...full,
    id,
    phone: '+919812345678',
    archived: false,
    version: 1,
  });
  await add('Baby of Meera');
  assert.equal((await run('add_patient', { id: uuidv7(), details: details('  ') })).status, 400);
  assert.equal((await run('add_patient', { id: uuidv7(), details: details('X', { birthYear: 2999 }) })).status, 400);
  assert.equal((await run('add_patient', { id: uuidv7(), details: details('X', { phone: '12345' }) })).status, 400);
});

test('a family can share one number', async () => {
  const mother = await add('Sunita Das', { phone: '9811100001' });
  const son = await add('Rohan Das', { phone: '9811100001' });
  const reply = await read(mother);
  assert.deepEqual(reply.body.sameNumber.map((patient: { id: string }) => patient.id), [son]);
});

test('search finds part of a name, a misspelling and part of a number', async () => {
  assert.deepEqual(await search('sunita'), ['Sunita Das']);
  assert.deepEqual(await search('Sonita'), ['Sunita Das']);
  assert.deepEqual(await search('das'), ['Rohan Das', 'Sunita Das']);
  assert.deepEqual(await search('11000'), ['Rohan Das', 'Sunita Das']);
  assert.deepEqual(await search('+91 98111 00001'), ['Rohan Das', 'Sunita Das']);
  assert.deepEqual(await search('%'), []);
  assert.equal((await search(''))[0], 'Rohan Das');
});

test('an old copy cannot overwrite a newer one', async () => {
  const id = await add('Imran Ali');
  const change = (version: number, name: string) =>
    run('update_patient', { id, version, archived: false, details: details(name) });
  assert.deepEqual((await change(1, 'Imran Ali Khan')).body.result, { version: 2 });
  assert.equal((await change(1, 'Imran')).status, 409);
  assert.equal((await read(id)).body.patient.fullName, 'Imran Ali Khan');
});

test('an archived patient leaves the lists but can be found and restored', async () => {
  const id = await add('Gopal Verma', { phone: '9811100009' });
  const set = (version: number, archived: boolean) =>
    run('update_patient', { id, version, archived, details: details('Gopal Verma', { phone: '9811100009' }) });
  await set(1, true);
  assert.equal((await search('')).includes('Gopal Verma'), false);
  assert.deepEqual(await search('gopal'), ['Gopal Verma']);
  assert.equal((await read(id)).body.patient.archived, true);
  await set(2, false);
  assert.equal((await search(''))[0], 'Gopal Verma');

  const { entries } = (await clinic.call('GET', '/v1/audit', { token: owner })).body;
  assert.deepEqual(entries.slice(0, 2).map((e: { action: string; aboutName: string }) => [e.action, e.aboutName]), [
    ['patient.restored', 'Gopal Verma'],
    ['patient.archived', 'Gopal Verma'],
  ]);
});

test('patient logins cannot reach patient records or change them', async () => {
  const phone = '+919877000009';
  await clinic.call('POST', '/v1/patient-auth/code', { body: { phone } });
  const body = { phone, code: clinic.sent.at(-1)!.code, deviceName: 'Test phone' };
  const token = (await clinic.call('POST', '/v1/patient-auth/verify', { body })).body.tokens.accessToken;
  await clinic.acceptTerms(token);
  const id = await add('Private Person');
  assert.equal((await clinic.call('GET', `/v1/patients/${id}`, { token })).status, 403);
  assert.equal((await clinic.call('POST', '/v1/patients/search', { token, body: {} })).status, 403);
  assert.equal((await run('add_patient', { id: uuidv7(), details: details('X') }, token)).status, 403);
});
