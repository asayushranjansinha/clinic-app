// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import assert from 'node:assert/strict';
import { after, before, beforeEach, test } from 'node:test';
import { addDays, uuidv7 } from '@clinic/shared';
import { createClinic, type TestClinic } from './clinic.ts';

let clinic: TestClinic;
let owner: string;
let reception: string;
let general: string;
let dentist: string;
let ownerId: string;
let today: string;

before(async () => {
  clinic = await createClinic();
  ownerId = await clinic.addUser('+919811000001', { isOwner: true });
  await clinic.addUser('+919811000002', { isReception: true });
  general = await clinic.addUser('+919811000003', { isDoctor: true });
  dentist = await clinic.addUser('+919811000004', { isDoctor: true });
  await clinic.pool.query("UPDATE users SET specialty = 'dental', name = 'Dr. Teeth' WHERE id = $1", [dentist]);
  owner = (await clinic.signIn('+919811000001')).accessToken;
  reception = (await clinic.signIn('+919811000002')).accessToken;
  today = (await clinic.call('GET', '/v1/appointments', { token: reception })).body.today;
});
// Everyone from earlier tests leaves the list, so each test sees only its own patients.
beforeEach(() => clinic.pool.query('UPDATE patients SET archived_at = now() WHERE archived_at IS NULL'));
after(() => clinic.close());

const run = (type: string, input: object, token = owner) =>
  clinic.call('POST', '/v1/operations', { token, body: { id: uuidv7(), type, input } });
const followUp = (patientId: string, action: string, changes: object = {}, token = owner) =>
  run('record_follow_up', { id: uuidv7(), patientId, action, note: null, snoozeUntil: null, ...changes }, token);
const list = async () => (await clinic.call('GET', '/v1/recovery', { token: owner })).body;
const page = async (id: string) => (await clinic.call('GET', `/v1/patients/${id}/recovery`, { token: owner })).body;
const kindsOf = async (id: string) => (await page(id)).reasons.map((reason: { kind: string }) => reason.kind);

const insert = async (sql: string, values: unknown[]): Promise<string> => {
  const id = uuidv7();
  await clinic.pool.query(sql, [id, ...values]);
  return id;
};
const newPatient = (name = 'Asha') =>
  insert("INSERT INTO patients (id, full_name, phone, whatsapp_ok) VALUES ($1, $2, '+919811999999', true)", [name]);

/** Noon at the clinic, some days ago. Negative is still to come. */
const DAYS_AGO = "((now() AT TIME ZONE 'Asia/Kolkata')::date - $4::int + time '12:00') AT TIME ZONE 'Asia/Kolkata'";
const visited = (patientId: string, doctorId: string, daysAgo: number, returnBy: string | null = null) =>
  insert(
    `INSERT INTO visits (id, patient_id, doctor_id, started_at, finished_at, return_by)
     VALUES ($1, $2, $3, ${DAYS_AGO}, ${DAYS_AGO}, $5)`,
    [patientId, doctorId, daysAgo, returnBy],
  );
const appointment = (patientId: string, doctorId: string, daysAgo: number, status: string) =>
  insert(
    `INSERT INTO appointments (id, patient_id, doctor_id, visit_date, starts_at, ends_at, walk_in, status, booked_by, created_at)
     VALUES ($1, $2, $3, (now() AT TIME ZONE 'Asia/Kolkata')::date - $4::int, ${DAYS_AGO},
             ${DAYS_AGO} + interval '10 minutes', true, $5, $3, now() - interval '90 days')`,
    [patientId, doctorId, daysAgo, status],
  );
/** A course of three visits, one a week, started this many days ago. */
const treatment = (patientId: string, doctorId: string, daysAgo: number, status = 'active') =>
  insert(
    `INSERT INTO treatments (id, patient_id, doctor_id, title, price, sessions_planned, gap_days, status, started_on)
     VALUES ($1, $2, $3, 'Root canal', 100, 3, 7, $5, (now() AT TIME ZONE 'Asia/Kolkata')::date - $4::int)`,
    [patientId, doctorId, daysAgo, status],
  );
const workedOn = (visitId: string, treatmentId: string, sessionNo = 1) =>
  insert('INSERT INTO visit_treatments (id, visit_id, treatment_id, session_no) VALUES ($1, $2, $3, $4)', [
    visitId,
    treatmentId,
    sessionNo,
  ]);
let bills = 0;
const billed = (patientId: string, total: number, daysAgo: number) =>
  insert(
    `INSERT INTO invoices (id, number, patient_id, lines, total, issued_on, created_by)
     VALUES ($1, $2, $3, '[]', $5, (now() AT TIME ZONE 'Asia/Kolkata')::date - $4::int, $6)`,
    [`T-${(bills += 1)}`, patientId, daysAgo, total, ownerId],
  );
const paid = (patientId: string, billId: string | null, daysAgo: number, amount: number) =>
  insert(
    `INSERT INTO payments (id, receipt_id, patient_id, invoice_id, kind, amount, mode, received_at, received_by)
     VALUES ($1, $1, $2, $3, 'payment', $5, 'cash', ${DAYS_AGO}, $6)`,
    [patientId, billId, daysAgo, amount, ownerId],
  );

test('only the owner can see the list or write follow-ups', async () => {
  const patient = await newPatient();
  for (const url of ['/v1/recovery', `/v1/patients/${patient}/recovery`]) {
    assert.equal((await clinic.call('GET', url, { token: reception })).status, 403);
  }
  assert.equal((await followUp(patient, 'called', {}, reception)).status, 403);
  assert.equal((await followUp(uuidv7(), 'called')).status, 404);
});

test('a treatment left halfway is listed once its next visit is overdue', async () => {
  const patient = await newPatient();
  const course = await treatment(patient, dentist, 30);
  await workedOn(await visited(patient, dentist, 10), course);
  assert.deepEqual((await page(patient)).reasons, [
    { kind: 'treatment', since: addDays(today, -3), title: 'Root canal', sessionsDone: 1, sessionsPlanned: 3, doctorId: dentist, doctorName: 'Dr. Teeth' },
  ]);

  const onTime = await newPatient();
  await workedOn(await visited(onTime, dentist, 7), await treatment(onTime, dentist, 30));
  assert.deepEqual(await kindsOf(onTime), []);
});

test('finished, stopped and not yet agreed treatments are left alone', async () => {
  for (const status of ['proposed', 'finished', 'stopped']) {
    const patient = await newPatient();
    await treatment(patient, dentist, 60, status);
    assert.deepEqual(await kindsOf(patient), [], status);
  }
  const allDone = await newPatient();
  const course = await treatment(allDone, dentist, 60);
  for (const n of [1, 2, 3]) await workedOn(await visited(allDone, dentist, 50 - n), course, n);
  assert.deepEqual(await kindsOf(allDone), []);
});

test('a visit booked with the same kind of doctor takes someone off, another kind does not', async () => {
  const patient = await newPatient();
  await treatment(patient, dentist, 30);
  await appointment(patient, general, -3, 'booked');
  assert.deepEqual(await kindsOf(patient), ['treatment']);
  const booked = await appointment(patient, dentist, -3, 'booked');
  assert.deepEqual(await kindsOf(patient), []);
  await clinic.pool.query("UPDATE appointments SET status = 'cancelled' WHERE id = $1", [booked]);
  assert.deepEqual(await kindsOf(patient), ['treatment']);
});

test('a missed visit counts until the patient comes, even if nobody marked it', async () => {
  const marked = await newPatient();
  await appointment(marked, general, 0, 'no_show');
  const unmarked = await newPatient();
  await appointment(unmarked, general, 2, 'booked');
  const cancelled = await newPatient();
  await appointment(cancelled, general, 2, 'cancelled');
  const came = await newPatient();
  await appointment(came, general, 9, 'no_show');
  await appointment(came, general, 4, 'done');
  assert.deepEqual([await kindsOf(marked), await kindsOf(unmarked)], [['missed'], ['missed']]);
  assert.deepEqual([await kindsOf(cancelled), await kindsOf(came)], [[], []]);
});

test('a check-up is due the day after the doctor asked for, unless they were seen since', async () => {
  const late = await newPatient();
  await visited(late, general, 20, addDays(today, -1));
  const lastDay = await newPatient();
  await visited(lastDay, general, 20, today);
  const seen = await newPatient();
  await visited(seen, general, 20, addDays(today, -1));
  await visited(seen, general, 5);
  assert.deepEqual(await kindsOf(late), ['check_up']);
  assert.deepEqual([await kindsOf(lastDay), await kindsOf(seen)], [[], []]);
});

test('money is chased a week after the last bill or payment, and only what is left', async () => {
  const patient = await newPatient();
  const bill = await billed(patient, 50000, 20);
  await paid(patient, bill, 8, 20000);
  assert.deepEqual((await page(patient)).reasons, [{ kind: 'dues', since: addDays(today, -8), amount: 30000 }]);
  await paid(patient, bill, 1, 10000);
  assert.deepEqual(await kindsOf(patient), []);
  const settled = await newPatient();
  await paid(settled, await billed(settled, 50000, 20), 10, 50000);
  assert.deepEqual(await kindsOf(settled), []);
});

test('each lost patient appears once, with the main reason first', async () => {
  const patient = await newPatient('Meera');
  await billed(patient, 50000, 20);
  await visited(patient, general, 40, addDays(today, -30));
  await appointment(patient, dentist, 5, 'no_show');
  await treatment(patient, dentist, 30);
  const { people } = await list();
  assert.equal(people.length, 1);
  assert.deepEqual(people[0].reasons.map((one: any) => one.kind), ['treatment', 'missed', 'check_up', 'dues']);
  assert.equal(people[0].standing, 'to_contact');
});

test('someone called waits a week for an answer, but a new reason brings them up at once', async () => {
  const patient = await newPatient();
  await billed(patient, 50000, 20);
  assert.equal((await followUp(patient, 'called', { note: 'Will pay on Monday' })).status, 200);
  let { standing, lastFollowUp } = await page(patient);
  assert.deepEqual([standing, lastFollowUp.note, lastFollowUp.on], ['contacted', 'Will pay on Monday', today]);
  assert.equal((await list()).people[0].standing, 'contacted');

  await clinic.pool.query("UPDATE follow_ups SET at = at - interval '3 days' WHERE patient_id = $1", [patient]);
  assert.equal((await page(patient)).standing, 'contacted');
  await appointment(patient, general, 1, 'no_show');
  assert.equal((await page(patient)).standing, 'to_contact');
  await clinic.pool.query("UPDATE appointments SET status = 'cancelled' WHERE patient_id = $1", [patient]);
  await clinic.pool.query("UPDATE follow_ups SET at = at - interval '4 days' WHERE patient_id = $1", [patient]);
  assert.equal((await page(patient)).standing, 'to_contact');
});

test('a reminder hides someone until its day, which has to be ahead', async () => {
  const patient = await newPatient();
  await billed(patient, 50000, 20);
  assert.equal((await followUp(patient, 'snoozed')).status, 400);
  assert.equal((await followUp(patient, 'called', { snoozeUntil: addDays(today, 3) })).status, 400);
  assert.equal((await followUp(patient, 'snoozed', { snoozeUntil: today })).status, 400);
  assert.equal((await followUp(patient, 'snoozed', { snoozeUntil: addDays(today, 3) })).status, 200);
  assert.equal((await page(patient)).standing, 'snoozed');
  assert.deepEqual((await list()).people, []);
  await clinic.pool.query('UPDATE follow_ups SET snooze_until = $2 WHERE patient_id = $1', [patient, today]);
  assert.equal((await list()).people.length, 1);
});

test('someone not coming back stays away until reopened, or until they do come back', async () => {
  const patient = await newPatient();
  await treatment(patient, dentist, 30);
  await followUp(patient, 'not_returning', { note: 'Moved to Delhi' });
  await billed(patient, 50000, 20);
  assert.deepEqual([(await page(patient)).standing, (await list()).people.length], ['not_returning', 0]);
  await followUp(patient, 'reopened');
  assert.equal((await page(patient)).standing, 'to_contact');
  assert.deepEqual((await page(patient)).history.map((one: any) => one.action), ['reopened', 'not_returning']);

  await followUp(patient, 'not_returning');
  await clinic.pool.query("UPDATE follow_ups SET at = at - interval '20 days' WHERE patient_id = $1", [patient]);
  await visited(patient, general, 10);
  assert.equal((await page(patient)).standing, 'to_contact');
});

test('patients removed from the list are never chased', async () => {
  const patient = await newPatient();
  await billed(patient, 50000, 20);
  await clinic.pool.query('UPDATE patients SET archived_at = now() WHERE id = $1', [patient]);
  assert.deepEqual((await list()).people, []);
  assert.equal((await followUp(patient, 'called')).status, 404);
});

test('results count only what followed a call or message', async () => {
  const before = (await list()).results;
  const patient = await newPatient();
  const bill = await billed(patient, 90000, 40);
  await followUp(patient, 'called');
  await clinic.pool.query("UPDATE follow_ups SET at = at - interval '10 days' WHERE patient_id = $1", [patient]);
  await paid(patient, bill, 15, 10000); // Before the call.
  await paid(patient, bill, 5, 30000);
  const advance = await paid(patient, null, 4, 20000);
  await insert(
    `INSERT INTO payments (id, receipt_id, patient_id, kind, amount, mode, received_at, received_by, refund_of, note)
     VALUES ($1, $1, $2, 'refund', 5000, 'cash', now(), $3, $4, 'Too much')`,
    [patient, ownerId, advance],
  );
  await visited(patient, general, 5);
  const other = await newPatient(); // Never contacted.
  await paid(other, null, 2, 70000);
  await visited(other, general, 2);

  const { contacted, cameBack, received, days } = (await list()).results;
  assert.deepEqual(
    [days, contacted - before.contacted, cameBack - before.cameBack, received - before.received],
    [30, 1, 1, 45000],
  );
});
