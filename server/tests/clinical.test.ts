// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { uuidv7 } from '@clinic/shared';
import { createClinic, type TestClinic } from './clinic.ts';

interface Doctor {
  id: string;
  token: string;
}

let clinic: TestClinic;
let reception: string;
let general: Doctor;
let dentist: Doctor;
let physio: Doctor;

before(async () => {
  clinic = await createClinic();
  await clinic.addUser('+919866000001', { isReception: true });
  reception = (await clinic.signIn('+919866000001')).accessToken;
  general = await newDoctor('+919866000002', 'general');
  dentist = await newDoctor('+919866000003', 'dental');
  physio = await newDoctor('+919866000004', 'physiotherapy');
});
after(() => clinic.close());

async function newDoctor(phone: string, specialty: string): Promise<Doctor> {
  const id = await clinic.addUser(phone, { isDoctor: true });
  await clinic.pool.query('UPDATE users SET specialty = $2 WHERE id = $1', [id, specialty]);
  return { id, token: (await clinic.signIn(phone)).accessToken };
}

const run = (type: string, input: object, token: string) =>
  clinic.call('POST', '/v1/operations', { token, body: { id: uuidv7(), type, input } });

async function ok(type: string, input: object, token: string): Promise<any> {
  const reply = await run(type, input, token);
  assert.equal(reply.status, 200, JSON.stringify(reply.body));
  return reply.body.result;
}

async function refused(status: number, type: string, input: object, token: string): Promise<string> {
  const reply = await run(type, input, token);
  assert.equal(reply.status, status, JSON.stringify(reply.body));
  return JSON.stringify(reply.body);
}

async function newPatient(): Promise<string> {
  const id = uuidv7();
  const details = { fullName: 'Asha', phone: null, birthYear: null, gender: null, allergies: [], whatsappOk: false };
  await ok('add_patient', { id, details }, reception);
  return id;
}

async function walkIn(patientId: string, doctorId: string): Promise<string> {
  const id = uuidv7();
  const booking = { id, patientId, doctorId, when: { kind: 'now' }, reason: null, urgent: false };
  await ok('book_appointment', booking, reception);
  return id;
}

const notes = (patientId: string, changes: object = {}) => ({
  id: uuidv7(),
  version: 0,
  patientId,
  appointmentId: null,
  answers: {},
  readings: [],
  notes: null,
  patientSummary: null,
  returnBy: null,
  work: [],
  finish: false,
  ...changes,
});

async function addTreatment(doctor: Doctor, patientId: string, title: string, changes: object = {}): Promise<string> {
  const { services } = (await clinic.call('GET', '/v1/setup', { token: doctor.token })).body;
  const service = services.find((candidate: { title: string }) => candidate.title === title);
  const id = uuidv7();
  const plan = { sessionsPlanned: service.sessions, gapDays: service.gapDays, price: service.price };
  await ok('add_treatment', { id, patientId, serviceId: service.id, sites: [], agreed: true, ...plan, ...changes }, doctor.token);
  return id;
}

const record = async (patientId: string, token: string) =>
  (await clinic.call('GET', `/v1/patients/${patientId}/record`, { token })).body;
const statusOf = async (id: string) =>
  (await clinic.call('GET', `/v1/appointments/${id}`, { token: reception })).body.appointment.status;

test('a physician records a visit: form, blood pressure, notes and the day to return', async () => {
  const patientId = await newPatient();
  const appointmentId = await walkIn(patientId, general.id);
  const visit = notes(patientId, {
    appointmentId,
    answers: { symptoms: ['Fever', 'Cough'], diagnosis: 'Flu' },
    readings: [
      { type: 'bp_upper', value: 120 },
      { type: 'bp_lower', value: 80 },
      { type: 'temperature', value: 101.4 },
    ],
  });
  assert.deepEqual(await ok('save_visit', visit, general.token), { version: 1 });
  assert.equal(await statusOf(appointmentId), 'with_doctor');

  const finished = { ...visit, version: 1, notes: 'Worried', patientSummary: 'Rest', returnBy: '2090-01-01', finish: true };
  await ok('save_visit', finished, general.token);
  assert.equal(await statusOf(appointmentId), 'done');

  const [saved] = (await record(patientId, general.token)).visits;
  assert.equal(saved.finished, true);
  assert.deepEqual(saved.answers, visit.answers);
  assert.equal(saved.readings.length, 3);
  assert.equal(saved.readings.find((reading: { type: string }) => reading.type === 'temperature').value, 101.4);
  assert.deepEqual([saved.notes, saved.patientSummary, saved.returnBy], ['Worried', 'Rest', '2090-01-01']);
});

test('answers and readings that do not fit the form are refused, and nothing is saved', async () => {
  const patientId = await newPatient();
  const wrong = [
    { answers: { symptoms: ['Toothache'] } },
    { answers: { gums: 'Healthy' } },
    { readings: [{ type: 'pulse', value: 900 }] },
    { readings: [{ type: 'pain', value: 5 }] },
    { readings: [{ type: 'pulse', value: 70 }, { type: 'pulse', value: 71 }] },
    { returnBy: '2020-01-01' },
  ];
  for (const changes of wrong) await refused(400, 'save_visit', notes(patientId, changes), general.token);
  assert.equal((await record(patientId, general.token)).visits.length, 0);
});

test('a dentist works on two treatments in one visit, and only finished visits count', async () => {
  const patientId = await newPatient();
  const rootCanal = await addTreatment(dentist, patientId, 'Root canal', { sites: ['36'] });
  const filling = await addTreatment(dentist, patientId, 'Filling', { sites: ['11', '12'] });
  const visit = notes(patientId, {
    work: [
      { treatmentId: rootCanal, workDone: 'Opened' },
      { treatmentId: filling, workDone: null },
    ],
  });
  await ok('save_visit', visit, dentist.token);
  const done = async () => {
    const { treatments } = await record(patientId, dentist.token);
    return treatments.find((treatment: { id: string }) => treatment.id === rootCanal).sessionsDone;
  };
  assert.equal(await done(), 0);

  await ok('save_visit', { ...visit, version: 1, finish: true }, dentist.token);
  assert.equal(await done(), 1);

  await ok('save_visit', notes(patientId, { work: [{ treatmentId: rootCanal, workDone: null }], finish: true }), dentist.token);
  const { visits } = await record(patientId, dentist.token);
  assert.equal(visits[0].work[0].sessionNo, 2);
  assert.equal(await done(), 2);

  // Correcting the first visit keeps the number its session was given.
  await ok('save_visit', { ...visit, version: 2, work: [{ treatmentId: rootCanal, workDone: 'Cleaned' }] }, dentist.token);
  const first = (await record(patientId, dentist.token)).visits[1];
  assert.deepEqual([first.work.length, first.work[0].sessionNo, first.work[0].workDone, first.finished], [1, 1, 'Cleaned', true]);
});

test('a physiotherapist follows pain over a package of sessions', async () => {
  const patientId = await newPatient();
  const course = await addTreatment(physio, patientId, 'Package of 5 sessions', { sites: ['Left knee'] });
  for (const value of [8, 6]) {
    const visit = notes(patientId, {
      readings: [{ type: 'pain', value }],
      work: [{ treatmentId: course, workDone: null }],
      finish: true,
    });
    await ok('save_visit', visit, physio.token);
  }
  const { visits, treatments } = await record(patientId, physio.token);
  assert.deepEqual(visits.map((visit: any) => visit.readings[0].value), [6, 8]);
  assert.deepEqual([treatments[0].sessionsDone, treatments[0].sessionsPlanned], [2, 5]);
});

test('a plan waits for the patient, and cannot be worked on before', async () => {
  const patientId = await newPatient();
  const id = await addTreatment(dentist, patientId, 'Crown', { agreed: false, sites: ['21'] });
  const visit = notes(patientId, { work: [{ treatmentId: id, workDone: null }] });
  await refused(409, 'save_visit', visit, dentist.token);
  await refused(409, 'set_treatment_status', { id, version: 1, status: 'finished' }, dentist.token);
  await ok('set_treatment_status', { id, version: 1, status: 'active' }, dentist.token);
  await refused(409, 'set_treatment_status', { id, version: 1, status: 'stopped' }, dentist.token);
  await ok('save_visit', { ...visit, finish: true }, dentist.token);
  const { treatments } = await record(patientId, dentist.token);
  assert.equal(treatments[0].status, 'active');
  assert.notEqual(treatments[0].startedOn, null);
});

test('a plan can change length, but not below what is done, and keeps its price', async () => {
  const patientId = await newPatient();
  const id = await addTreatment(dentist, patientId, 'Root canal', { price: 500000 });
  for (let i = 0; i < 2; i += 1) {
    await ok('save_visit', notes(patientId, { work: [{ treatmentId: id, workDone: null }], finish: true }), dentist.token);
  }
  const { version } = (await record(patientId, dentist.token)).treatments[0];
  await refused(400, 'change_treatment', { id, version, sessionsPlanned: 1, gapDays: null }, dentist.token);
  await ok('change_treatment', { id, version, sessionsPlanned: 4, gapDays: 14 }, dentist.token);
  await clinic.pool.query("UPDATE services SET default_price = 1 WHERE title = 'Root canal'");
  const [saved] = (await record(patientId, dentist.token)).treatments;
  assert.deepEqual([saved.sessionsPlanned, saved.gapDays, saved.price], [4, 14, 500000]);
});

test('one patient cannot be given the treatment or appointment of another', async () => {
  const [one, other] = [await newPatient(), await newPatient()];
  const treatmentId = await addTreatment(dentist, one, 'Crown');
  await refused(404, 'save_visit', notes(other, { work: [{ treatmentId, workDone: null }] }), dentist.token);
  const appointmentId = await walkIn(one, dentist.id);
  await refused(404, 'save_visit', notes(other, { appointmentId }), dentist.token);
});

test('an appointment has one set of notes, and only their author changes them', async () => {
  const patientId = await newPatient();
  const appointmentId = await walkIn(patientId, general.id);
  const visit = notes(patientId, { appointmentId });
  await ok('save_visit', visit, general.token);
  await refused(409, 'save_visit', notes(patientId, { appointmentId }), dentist.token);
  await refused(403, 'save_visit', { ...visit, version: 1 }, dentist.token);
  await refused(409, 'save_visit', visit, general.token);
  await ok('save_visit', { ...visit, version: 1 }, general.token);
});

test('notes cannot begin for a visit that was cancelled', async () => {
  const patientId = await newPatient();
  const appointmentId = await walkIn(patientId, general.id);
  const { version } = (await clinic.call('GET', `/v1/appointments/${appointmentId}`, { token: reception })).body.appointment;
  await ok('set_appointment_status', { id: appointmentId, version, status: 'cancelled' }, reception);
  await refused(409, 'save_visit', notes(patientId, { appointmentId }), general.token);
});

test('conditions stay on the chart until removed', async () => {
  const patientId = await newPatient();
  const missing = { id: uuidv7(), patientId, chartKind: 'teeth', site: '18', condition: 'Missing', note: null };
  await ok('add_condition', missing, dentist.token);
  await refused(400, 'add_condition', { ...missing, id: uuidv7(), site: '99' }, dentist.token);
  await refused(400, 'add_condition', { ...missing, id: uuidv7(), condition: 'Scar' }, dentist.token);
  assert.equal((await record(patientId, dentist.token)).conditions[0].site, '18');
  await ok('remove_condition', { id: missing.id }, dentist.token);
  assert.equal((await record(patientId, dentist.token)).conditions.length, 0);
  await refused(404, 'remove_condition', { id: missing.id }, dentist.token);
});

test('an old visit keeps the questions it was asked', async () => {
  const patientId = await newPatient();
  await ok('save_visit', notes(patientId, { answers: { diagnosis: 'Cold' }, finish: true }), general.token);
  await clinic.pool.query("UPDATE form_templates SET active = false WHERE specialty = 'general'");
  await clinic.pool.query(
    `INSERT INTO form_templates (id, specialty, kind, version, fields)
     VALUES ($1, 'general', 'visit', 2, '[{"key":"story","label":"Story","type":"text"}]')`,
    [uuidv7()],
  );
  await ok('save_visit', notes(patientId, { answers: { story: 'New' }, finish: true }), general.token);
  const { visits } = await record(patientId, general.token);
  assert.equal(visits[0].fields.length, 1);
  assert.ok(visits[1].fields.some((field: { key: string }) => field.key === 'diagnosis'));
});

test('reception and an owner who is not a doctor never see clinical records', async () => {
  const patientId = await newPatient();
  await clinic.addUser('+919866000009', { isOwner: true });
  const owner = (await clinic.signIn('+919866000009')).accessToken;
  for (const token of [reception, owner]) {
    assert.equal((await clinic.call('GET', `/v1/patients/${patientId}/record`, { token })).status, 403);
    assert.equal((await clinic.call('GET', '/v1/setup', { token })).status, 403);
    await refused(403, 'save_visit', notes(patientId), token);
  }
  // The log tells the owner that notes were written, but not what they say.
  await ok('save_visit', notes(patientId, { notes: 'Very private' }), general.token);
  const { body } = await clinic.call('GET', '/v1/audit', { token: owner });
  assert.equal(body.entries[0].action, 'visit.started');
  assert.ok(!JSON.stringify(body).includes('Very private'));
});

test('a treatment only moves forward with a doctor of its own specialty', async () => {
  const patientId = await newPatient();
  const treatmentId = await addTreatment(dentist, patientId, 'Root canal', { sites: ['36'] });
  const visit = notes(patientId, { work: [{ treatmentId, workDone: null }], finish: true });
  await refused(403, 'save_visit', visit, physio.token);
  const [treatment] = (await record(patientId, physio.token)).treatments;
  assert.deepEqual([treatment.specialty, treatment.sessionsDone], ['dental', 0]);
  await ok('save_visit', visit, dentist.token);
});
