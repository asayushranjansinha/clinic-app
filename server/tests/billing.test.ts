// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { uuidv7 } from '@clinic/shared';
import { createClinic, type TestClinic } from './clinic.ts';

let clinic: TestClinic;
let owner: string;
let reception: string;
let doctor: string;
let services: { id: string; title: string; price: number; specialty: string }[];

before(async () => {
  clinic = await createClinic();
  await clinic.addUser('+919888000001', { isOwner: true });
  await clinic.addUser('+919888000002', { isReception: true });
  await clinic.addUser('+919888000003', { isDoctor: true });
  owner = (await clinic.signIn('+919888000001')).accessToken;
  reception = (await clinic.signIn('+919888000002')).accessToken;
  doctor = (await clinic.signIn('+919888000003')).accessToken;
  services = (await clinic.call('GET', '/v1/services', { token: reception })).body.services;
});
after(() => clinic.close());

const run = (type: string, input: object, token = reception, id = uuidv7()) =>
  clinic.call('POST', '/v1/operations', { token, body: { id, type, input } });

async function ok(type: string, input: object, token = reception): Promise<any> {
  const reply = await run(type, input, token);
  assert.equal(reply.status, 200, JSON.stringify(reply.body));
  return reply.body.result;
}
async function refused(status: number, type: string, input: object, token = reception): Promise<void> {
  const reply = await run(type, input, token);
  assert.equal(reply.status, status, JSON.stringify(reply.body));
}

async function newPatient(): Promise<string> {
  const id = uuidv7();
  const details = { fullName: 'Asha', phone: null, birthYear: null, gender: null, allergies: [], whatsappOk: false };
  await ok('add_patient', { id, details });
  return id;
}
const account = async (id: string) => (await clinic.call('GET', `/v1/patients/${id}/account`, { token: reception })).body;

const service = (title: string) => services.find((one) => one.title === title && one.specialty === 'general')!;
const consultation = (quantity = 1) => ({ kind: 'service', serviceId: service('Consultation').id, quantity });
/** A consultation costs 500 rupees in the sample setup. */
const PRICE = 50000;

async function bill(patientId: string, changes: object = {}, token = reception): Promise<string> {
  const id = uuidv7();
  await ok('add_bill', { id, patientId, lines: [consultation()], discount: 0, expectedTotal: PRICE, ...changes }, token);
  return id;
}
async function pay(patientId: string, amount: number, changes: object = {}): Promise<string> {
  const id = uuidv7();
  await ok('take_payment', { id, patientId, amount, mode: 'cash', billId: null, ...changes });
  return id;
}

test('a bill is paid in parts until nothing is due', async () => {
  const patient = await newPatient();
  await bill(patient);
  await pay(patient, 20000);
  assert.equal((await account(patient)).due, 30000);
  await pay(patient, 30000, { mode: 'upi' });
  const { due, advance, bills, receipts } = await account(patient);
  assert.deepEqual([due, advance, bills[0].paid], [0, 0, PRICE]);
  assert.match(bills[0].number, /^INV-\d{4}-\d{4}$/);
  assert.deepEqual(receipts.map((one: any) => one.mode), ['upi', 'cash']);
  assert.deepEqual(receipts[0].bills, [bills[0].number]);
});

test('bill numbers follow each other, even when made together', async () => {
  const patient = await newPatient();
  await Promise.all([1, 2, 3, 4].map(() => bill(patient)));
  const numbers = (await account(patient)).bills.map((one: any) => Number(one.number.slice(-4))).sort((a: number, b: number) => a - b);
  assert.deepEqual(numbers, numbers.map((_: number, i: number) => numbers[0] + i));
});

test('prices come from the clinic, not from the phone', async () => {
  const patient = await newPatient();
  const base = { id: uuidv7(), patientId: patient, lines: [consultation(2)], discount: 0 };
  await refused(409, 'add_bill', { ...base, expectedTotal: 1 });
  await refused(400, 'add_bill', { ...base, lines: [consultation(), consultation()], expectedTotal: PRICE * 2 });
  await refused(400, 'add_bill', { ...base, lines: [], expectedTotal: 0 });
  await ok('add_bill', { ...base, expectedTotal: PRICE * 2 });
});

test('an advance pays the next bill by itself, and too much money becomes an advance', async () => {
  const patient = await newPatient();
  const receipt = await pay(patient, 80000);
  assert.equal((await account(patient)).advance, 80000);
  await bill(patient);
  let now = await account(patient);
  assert.deepEqual([now.due, now.advance], [0, 30000]);
  // Still one receipt of the full amount, however it was divided.
  assert.deepEqual(now.receipts.map((one: any) => [one.id, one.amount]), [[receipt, 80000]]);
  await bill(patient);
  now = await account(patient);
  assert.deepEqual([now.due, now.advance], [20000, 0]);
});

test('a payment can go to a chosen bill first', async () => {
  const patient = await newPatient();
  const older = await bill(patient);
  const newer = await bill(patient);
  await pay(patient, 60000, { billId: newer });
  const { bills } = await account(patient);
  const paid = (id: string) => bills.find((one: any) => one.id === id).paid;
  assert.deepEqual([paid(newer), paid(older)], [PRICE, 10000]);
});

test('only the owner gives discounts, cancels and gives money back', async () => {
  const patient = await newPatient();
  const discounted = { id: uuidv7(), patientId: patient, lines: [consultation()], discount: 10000, expectedTotal: 40000 };
  await refused(403, 'add_bill', discounted);
  await ok('add_bill', discounted, owner);
  await refused(400, 'add_bill', { ...discounted, id: uuidv7(), discount: 60000, expectedTotal: 0 }, owner);
  const receipt = await pay(patient, 1000);
  await refused(403, 'change_discount', { id: discounted.id, version: 1, discount: 0 });
  await refused(403, 'cancel_bill', { id: discounted.id, version: 1, reason: 'x' });
  await refused(403, 'cancel_receipt', { id: receipt, reason: 'x' });
  await refused(403, 'give_back', { id: uuidv7(), patientId: patient, amount: 100, mode: 'cash', reason: 'x' });
});

test('a later discount and a cancelled bill turn paid money into an advance', async () => {
  const patient = await newPatient();
  const id = await bill(patient);
  await pay(patient, PRICE);
  await ok('change_discount', { id, version: 1, discount: 10000 }, owner);
  let now = await account(patient);
  assert.deepEqual([now.due, now.advance, now.bills[0].total], [0, 10000, 40000]);
  await refused(409, 'cancel_bill', { id, version: 1, reason: 'Wrong patient' }, owner);
  await ok('cancel_bill', { id, version: 2, reason: 'Wrong patient' }, owner);
  now = await account(patient);
  assert.deepEqual([now.due, now.advance, now.bills[0].cancelled], [0, PRICE, true]);
  await refused(409, 'change_discount', { id, version: 3, discount: 0 }, owner);
});

test('only an advance is given back, and never more than there is', async () => {
  const patient = await newPatient();
  await bill(patient);
  const first = await pay(patient, 60000);
  await pay(patient, 5000, { mode: 'upi' });
  const back = { id: uuidv7(), patientId: patient, amount: 12000, mode: 'cash', reason: 'Asked for it' };
  await refused(409, 'give_back', { ...back, amount: 15001 }, owner);
  await ok('give_back', back, owner);
  assert.equal((await account(patient)).advance, 3000);

  await refused(409, 'cancel_receipt', { id: first, reason: 'Mistake' }, owner);
  await ok('cancel_receipt', { id: back.id, reason: 'Never handed over' }, owner);
  assert.equal((await account(patient)).advance, 15000);
  await ok('cancel_receipt', { id: first, reason: 'Mistake' }, owner);
  await refused(409, 'cancel_receipt', { id: first, reason: 'Mistake' }, owner);
  const now = await account(patient);
  assert.deepEqual([now.due, now.advance], [PRICE - 5000, 0]);
  assert.equal(now.receipts.find((one: any) => one.id === first).cancelReason, 'Mistake');
});

test('a retried payment is taken once', async () => {
  const patient = await newPatient();
  const operation = uuidv7();
  const input = { id: uuidv7(), patientId: patient, amount: 700, mode: 'cash', billId: null };
  await Promise.all([1, 2, 3].map(() => run('take_payment', input, reception, operation)));
  assert.equal((await account(patient)).advance, 700);
});

test('a treatment is billed once, after the patient agreed', async () => {
  const patient = await newPatient();
  const wound = service('Wound dressing');
  const treatment = { id: uuidv7(), patientId: patient, serviceId: wound.id, sites: [], price: 45000, sessionsPlanned: 3, gapDays: 2, agreed: false };
  await ok('add_treatment', treatment, doctor);
  assert.deepEqual((await account(patient)).unbilled, []);
  await ok('set_treatment_status', { id: treatment.id, version: 1, status: 'active' }, doctor);
  assert.equal((await account(patient)).unbilled[0].price, 45000);

  const lines = [{ kind: 'treatment', treatmentId: treatment.id }];
  const id = await bill(patient, { lines, expectedTotal: 45000 });
  assert.deepEqual((await account(patient)).unbilled, []);
  await refused(409, 'add_bill', { id: uuidv7(), patientId: patient, lines, discount: 0, expectedTotal: 45000 });
  await ok('cancel_bill', { id, version: 1, reason: 'Change of plan' }, owner);
  assert.equal((await account(patient)).unbilled.length, 1);
  // Someone else's treatment cannot be put on a bill.
  await refused(409, 'add_bill', { id: uuidv7(), patientId: await newPatient(), lines, discount: 0, expectedTotal: 45000 });
});

test('the drawer counts only cash, and a difference needs a reason', async () => {
  const cash = async () => (await clinic.call('GET', '/v1/cash', { token: reception })).body;
  assert.equal((await clinic.call('GET', '/v1/cash', { token: doctor })).status, 403);
  const { received, givenBack, today } = await cash();
  const patient = await newPatient();
  await pay(patient, 9000);
  await pay(patient, 4000, { mode: 'upi' });
  assert.equal((await cash()).received, received + 9000);

  const expected = received + 9000 - givenBack;
  const close = { day: today, expected, counted: expected - 500, note: null };
  await refused(409, 'close_cash', { ...close, expected: expected - 1 });
  await refused(400, 'close_cash', close);
  await refused(400, 'close_cash', { ...close, day: '2099-01-01' });
  await ok('close_cash', { ...close, note: 'Gave change' });
  assert.equal((await cash()).closed.counted, expected - 500);
  await ok('close_cash', { ...close, counted: expected });
  assert.deepEqual([(await cash()).closed.counted, (await cash()).closed.note], [expected, null]);
});

test('cash from an earlier day waits to be counted, by the clinic’s clock', async () => {
  const patient = await newPatient();
  const receipt = await pay(patient, 1000);
  // Half past midnight in Kolkata is still the evening before in UTC.
  await clinic.pool.query(
    "UPDATE payments SET received_at = ((now() AT TIME ZONE 'Asia/Kolkata')::date - 1 + time '00:30') AT TIME ZONE 'Asia/Kolkata' WHERE receipt_id = $1",
    [receipt],
  );
  const { uncounted } = (await clinic.call('GET', '/v1/cash', { token: reception })).body;
  assert.equal(uncounted.length, 1);
  const day = (await clinic.call('GET', `/v1/cash?date=${uncounted[0]}`, { token: reception })).body;
  assert.equal(day.received, 1000);
  await ok('close_cash', { day: uncounted[0], expected: 1000, counted: 1000, note: null });
  assert.deepEqual((await clinic.call('GET', '/v1/cash', { token: reception })).body.uncounted, []);
});

test('cash given back beyond what came in leaves nothing to count', async () => {
  const patient = await newPatient();
  await pay(patient, 3000);
  await ok('give_back', { id: uuidv7(), patientId: patient, amount: 3000, mode: 'cash', reason: 'Asked for it' }, owner);
  // The payment came in four days ago and the money went back a day later.
  const move = (kind: string, days: number) =>
    clinic.pool.query('UPDATE payments SET received_at = received_at - make_interval(days => $1) WHERE patient_id = $2 AND kind = $3', [days, patient, kind]);
  await move('payment', 4);
  await move('refund', 3);
  const { uncounted } = (await clinic.call('GET', '/v1/cash', { token: reception })).body;
  assert.equal(uncounted.length, 2);
  const close = { day: uncounted[0], counted: 0, note: null };
  await refused(409, 'close_cash', { ...close, expected: -3000 });
  await ok('close_cash', { ...close, expected: 0 });

  // Cash added after a count makes that day ask for another one.
  await ok('close_cash', { day: uncounted[1], expected: 3000, counted: 3000, note: null });
  assert.deepEqual((await clinic.call('GET', '/v1/cash', { token: reception })).body.uncounted, []);
  await pay(patient, 500);
  await move('payment', 4);
  await clinic.pool.query("UPDATE payments SET received_at = received_at + interval '4 days' WHERE patient_id = $1 AND kind = 'payment' AND amount <> 500", [patient]);
  assert.deepEqual((await clinic.call('GET', '/v1/cash', { token: reception })).body.uncounted, [uncounted[1]]);
});

test('the owner’s report adds up, and nobody else sees it', async () => {
  const report = async (token = owner) => clinic.call('GET', '/v1/reports/collections', { token });
  assert.equal((await report(reception)).status, 403);
  assert.equal((await report(doctor)).status, 403);
  const before = (await report()).body;
  const patient = await newPatient();
  await bill(patient);
  await pay(patient, 20000, { mode: 'card' });
  const mistake = await pay(patient, 5000, { mode: 'card' });
  await ok('cancel_receipt', { id: mistake, reason: 'Mistake' }, owner);
  const now = (await report()).body;
  assert.equal(now.received.card, before.received.card + 20000);
  assert.equal(now.billed, before.billed + PRICE);
  assert.equal(now.totalDue, before.totalDue + 30000);
  const { cash, upi, card } = now.received;
  assert.equal(now.byStaff.reduce((sum: number, one: any) => sum + one.amount, 0), cash + upi + card);
});
