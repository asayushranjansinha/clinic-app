// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { uuidv7 } from '@clinic/shared';
import { createClinic, type TestClinic } from './clinic.ts';

let clinic: TestClinic;
let reception: string;
let owner: string;
let doctor: string;
let colleague: string;

before(async () => {
  clinic = await createClinic();
  const signIn = async (phone: string, roles: object) => {
    await clinic.addUser(phone, roles);
    return (await clinic.signIn(phone)).accessToken;
  };
  reception = await signIn('+919877000001', { isReception: true });
  doctor = await signIn('+919877000002', { isDoctor: true });
  colleague = await signIn('+919877000003', { isDoctor: true });
  owner = await signIn('+919877000004', { isOwner: true });
});
after(() => clinic.close());

const run = (type: string, input: object, token = doctor) =>
  clinic.call('POST', '/v1/operations', { token, body: { id: uuidv7(), type, input } });

async function expect(status: number, type: string, input: object, token = doctor): Promise<void> {
  const reply = await run(type, input, token);
  assert.equal(reply.status, status, JSON.stringify(reply.body));
}

const tablet = { name: 'Paracetamol 500', dose: '1 tablet', times: ['morning', 'night'], food: 'after', days: 5, note: null };
const syrup = { ...tablet, name: 'Cough syrup', dose: '5 ml' };

/** A patient seen by `doctor`, with a day to come back. */
async function newVisit(): Promise<{ patientId: string; visitId: string }> {
  const patientId = uuidv7();
  const visitId = uuidv7();
  const details = { fullName: 'Asha', phone: null, birthYear: null, gender: null, allergies: [], whatsappOk: false };
  await expect(200, 'add_patient', { id: patientId, details }, reception);
  await expect(200, 'save_visit', {
    id: visitId,
    version: 0,
    patientId,
    appointmentId: null,
    answers: {},
    readings: [],
    notes: 'Private thought',
    patientSummary: null,
    returnBy: '2099-01-01',
    work: [],
    finish: true,
  });
  return { patientId, visitId };
}

const prescription = (visit: { patientId: string; visitId: string }, changes: object = {}) => ({
  id: uuidv7(),
  ...visit,
  items: [tablet],
  advice: null,
  replacesId: null,
  ...changes,
});

test('reception and the owner print the latest prescription without seeing the record', async () => {
  const visit = await newVisit();
  const path = `/v1/patients/${visit.patientId}/prescription`;
  assert.equal((await clinic.call('GET', path, { token: reception })).body.prescription, null);
  await expect(200, 'issue_prescription', prescription(visit, { advice: 'Rest' }));

  const reply = await clinic.call('GET', path, { token: reception });
  assert.equal(reply.status, 200);
  assert.deepEqual(reply.body.prescription.items, [tablet]);
  assert.equal(reply.body.prescription.doctor.registrationNo, 'T-1');
  assert.equal(reply.body.returnBy, '2099-01-01');
  assert.ok(!JSON.stringify(reply.body).includes('Private thought'));
  for (const token of [reception, owner]) {
    assert.equal((await clinic.call('GET', path, { token })).status, 200);
    assert.equal((await clinic.call('GET', `/v1/patients/${visit.patientId}/record`, { token })).status, 403);
    await expect(403, 'issue_prescription', prescription(visit), token);
  }
});

test('a correction replaces the prescription it was made from, and only that one', async () => {
  const visit = await newVisit();
  const first = prescription(visit);
  await expect(200, 'issue_prescription', first);
  await expect(409, 'issue_prescription', prescription(visit));
  const second = prescription(visit, { items: [syrup], replacesId: first.id });
  await expect(200, 'issue_prescription', second);
  await expect(409, 'issue_prescription', prescription(visit, { replacesId: first.id }));

  const record = await clinic.call('GET', `/v1/patients/${visit.patientId}/record`, { token: doctor });
  assert.deepEqual(record.body.prescriptions.map(({ id }: { id: string }) => id), [second.id]);
  await assert.rejects(clinic.pool.query("UPDATE prescriptions SET advice = 'x'"), /permission denied/);
});

test('a prescription can be taken back, and is then not printed', async () => {
  const visit = await newVisit();
  await expect(400, 'issue_prescription', prescription(visit, { items: [] }));
  const first = prescription(visit);
  await expect(200, 'issue_prescription', first);
  await expect(200, 'issue_prescription', prescription(visit, { items: [], replacesId: first.id }));
  const reply = await clinic.call('GET', `/v1/patients/${visit.patientId}/prescription`, { token: reception });
  assert.equal(reply.body.prescription, null);
});

test('only the doctor of the visit prescribes, for the right patient, and says when to take it', async () => {
  const visit = await newVisit();
  const other = await newVisit();
  await expect(403, 'issue_prescription', prescription(visit), colleague);
  await expect(404, 'issue_prescription', prescription({ ...visit, patientId: other.patientId }));
  await expect(400, 'issue_prescription', prescription(visit, { items: [{ ...tablet, times: [] }] }));
  await expect(200, 'issue_prescription', prescription(visit, { items: [{ ...tablet, times: [], note: 'Once a week' }] }));
});

test('sets belong to the doctor who made them, and a removed name can be used again', async () => {
  const set = { id: uuidv7(), name: 'Fever', items: [tablet, syrup] };
  await expect(200, 'add_prescription_set', set);
  await expect(409, 'add_prescription_set', { ...set, id: uuidv7(), name: 'fever' });
  await expect(404, 'remove_prescription_set', { id: set.id }, colleague);

  const setup = async (token: string) => (await clinic.call('GET', '/v1/setup', { token })).body;
  assert.deepEqual((await setup(doctor)).prescriptionSets, [set]);
  assert.deepEqual((await setup(colleague)).prescriptionSets, []);
  await expect(200, 'remove_prescription_set', { id: set.id });
  await expect(200, 'add_prescription_set', { ...set, id: uuidv7() });
});

test('the medicines a doctor uses most come first, as written last', async () => {
  const visits = [await newVisit(), await newVisit(), await newVisit()];
  for (const visit of visits) await expect(200, 'issue_prescription', prescription(visit, { items: [syrup] }), doctor);
  const latest = { ...syrup, dose: '10 ml' };
  await expect(200, 'issue_prescription', prescription(await newVisit(), { items: [latest] }));
  const { usualMedicines } = (await clinic.call('GET', '/v1/setup', { token: doctor })).body;
  assert.deepEqual(usualMedicines[0], latest);
  assert.equal(usualMedicines.filter(({ name }: { name: string }) => name === syrup.name).length, 1);
});
