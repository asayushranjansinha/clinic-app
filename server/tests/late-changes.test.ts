// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { uuidv7 } from '@clinic/shared';
import { createClinic, type TestClinic } from './clinic.ts';

const DAY = 24 * 60 * 60;

let clinic: TestClinic;
let doctorId: string;
let token: string;

before(async () => {
  clinic = await createClinic();
  doctorId = await clinic.addUser('+919877000001', { isDoctor: true, isReception: true });
  token = (await clinic.signIn('+919877000001')).accessToken;
});
after(() => clinic.close());

/** Sends a change the way a phone does after `waitedSeconds` without internet. */
const send = (type: string, input: object, waitedSeconds?: number, id = uuidv7()) =>
  clinic.call('POST', '/v1/operations', { token, body: { id, type, input, waitedSeconds } });

async function ok(type: string, input: object, waitedSeconds?: number, id?: string): Promise<any> {
  const reply = await send(type, input, waitedSeconds, id);
  assert.equal(reply.status, 200, JSON.stringify(reply.body));
  return reply.body.result;
}

async function newPatient(): Promise<string> {
  const id = uuidv7();
  const details = { fullName: 'Asha', phone: null, birthYear: null, gender: null, allergies: [], whatsappOk: false };
  await ok('add_patient', { id, details });
  return id;
}

/** How long ago a moment in the database was, in whole days. */
async function daysAgo(sql: string, id: string): Promise<number> {
  const { rows } = await clinic.pool.query<{ days: number }>(
    `SELECT round(extract(epoch FROM now() - (${sql})) / ${DAY})::int AS days`,
    [id],
  );
  return rows[0]!.days;
}

const payment = (patientId: string, id = uuidv7()) => ({ id, patientId, amount: 50000, mode: 'cash', billId: null });

test('a payment sent the next day counts on the day it was taken', async () => {
  const input = payment(await newPatient());
  await ok('take_payment', input, DAY);
  assert.equal(await daysAgo('SELECT received_at FROM payments WHERE receipt_id = $1', input.id), 1);
});

test('a phone cannot backdate a change further than a month', async () => {
  const input = payment(await newPatient());
  await ok('take_payment', input, 400 * DAY);
  assert.equal(await daysAgo('SELECT received_at FROM payments WHERE receipt_id = $1', input.id), 30);
  assert.equal((await send('take_payment', payment(await newPatient()), -60)).status, 400);
});

test('sending the same change again after a lost answer saves it once', async () => {
  const patientId = await newPatient();
  const input = payment(patientId);
  const id = uuidv7();
  await ok('take_payment', input, 60, id);
  await ok('take_payment', input, 120, id);
  const { body } = await clinic.call('GET', `/v1/patients/${patientId}/account`, { token });
  assert.deepEqual([body.receipts.length, body.advance], [1, 50000]);
});

test('a visit of yesterday, sent today, stays in yesterday from arrival to notes', async () => {
  const patientId = await newPatient();
  const id = uuidv7();
  await ok('book_appointment', { id, patientId, doctorId, when: { kind: 'now' }, reason: null, urgent: false }, DAY);
  const notes = {
    id: uuidv7(),
    version: 0,
    patientId,
    appointmentId: id,
    answers: {},
    readings: [],
    notes: 'Rest',
    patientSummary: null,
    returnBy: null,
    work: [],
    finish: true,
  };
  await ok('save_visit', notes, DAY - 600);

  const { appointment, today } = (await clinic.call('GET', `/v1/appointments/${id}`, { token })).body;
  assert.equal(appointment.status, 'done');
  assert.notEqual(appointment.date, today);
  const { visits } = (await clinic.call('GET', `/v1/patients/${patientId}/record`, { token })).body;
  assert.equal(visits[0].date, appointment.date);
  assert.equal(await daysAgo('SELECT finished_at FROM visits WHERE id = $1', notes.id), 1);
});

test('steps made in a row without internet are accepted in the same order', async () => {
  const patientId = await newPatient();
  const id = uuidv7();
  await ok('book_appointment', { id, patientId, doctorId, when: { kind: 'now' }, reason: null, urgent: false }, 300);
  await ok('set_appointment_status', { id, version: 1, status: 'with_doctor' }, 200);
  await ok('set_appointment_status', { id, version: 2, status: 'done' }, 100);
  const repeated = await send('set_appointment_status', { id, version: 2, status: 'with_doctor' }, 50);
  assert.equal(repeated.status, 409);
});
