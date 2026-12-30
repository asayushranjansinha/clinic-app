// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { uuidv7 } from '@clinic/shared';
import { createClinic, type TestClinic } from './clinic.ts';

const DAY = '2090-01-04';
const WEEKDAY = new Date(`${DAY}T00:00:00Z`).getUTCDay();
const EVERY_DAY = [0, 1, 2, 3, 4, 5, 6];

let clinic: TestClinic;
let token: string;
let phones = 0;

before(async () => {
  clinic = await createClinic();
  await clinic.addUser('+919855000001', { isReception: true });
  token = (await clinic.signIn('+919855000001')).accessToken;
});
after(() => clinic.close());

const run = (type: string, input: object, as = token) =>
  clinic.call('POST', '/v1/operations', { token: as, body: { id: uuidv7(), type, input } });
const read = (url: string) => clinic.call('GET', url, { token });

async function ok(type: string, input: object): Promise<any> {
  const reply = await run(type, input);
  assert.equal(reply.status, 200, JSON.stringify(reply.body));
  return reply.body.result;
}

/** A doctor who works 10:00 to 12:00 on DAY, unless told otherwise. */
async function newDoctor(changes: object = {}): Promise<{ id: string; hoursId: string }> {
  const id = await clinic.addUser(`+9198550001${String((phones += 1)).padStart(2, '0')}`, { isDoctor: true });
  await ok('save_hours', {
    doctorId: id,
    replaces: [],
    weekdays: [WEEKDAY],
    opensAt: '10:00',
    closesAt: '12:00',
    bookingMode: 'time',
    slotMinutes: 30,
    maxTokens: null,
    ...changes,
  });
  const { doctors } = (await read('/v1/doctors')).body;
  return { id, hoursId: doctors.find((doctor: { id: string }) => doctor.id === id).hours[0].id };
}

async function newPatient(): Promise<string> {
  const id = uuidv7();
  const details = { fullName: 'Asha', phone: null, birthYear: null, gender: null, allergies: [], whatsappOk: false };
  await ok('add_patient', { id, details });
  return id;
}

const at = (time: string, date = DAY) => ({ kind: 'time', date, time });
const visit = async (doctorId: string, when: object, changes: object = {}) => ({
  id: uuidv7(),
  patientId: await newPatient(),
  doctorId,
  when,
  reason: null,
  urgent: false,
  ...changes,
});
const find = async (id: string) => (await read(`/v1/appointments/${id}`)).body.appointment;
const slots = async (doctorId: string, date = DAY) =>
  (await read(`/v1/slots?doctorId=${doctorId}&date=${date}`)).body.sessions;

test('a booked time is no longer offered, and comes back when the visit is cancelled', async () => {
  const doctor = await newDoctor();
  const booking = await visit(doctor.id, at('10:30'), { reason: 'Toothache' });
  await ok('book_appointment', booking);
  assert.deepEqual((await slots(doctor.id))[0].times, ['10:00', '11:00', '11:30']);

  const saved = await find(booking.id);
  assert.deepEqual(
    [saved.status, saved.date, saved.startsAt, saved.endsAt, saved.reason],
    ['booked', DAY, '10:30', '11:00', 'Toothache'],
  );
  await ok('set_appointment_status', { id: booking.id, version: saved.version, status: 'cancelled' });
  assert.equal((await slots(doctor.id))[0].times.length, 4);
});

test('two people booking the same time at once never both get it', async () => {
  const doctor = await newDoctor();
  const bookings = await Promise.all(Array.from({ length: 6 }, () => visit(doctor.id, at('11:00'))));
  const replies = await Promise.all(bookings.map((booking) => run('book_appointment', booking)));
  assert.deepEqual(replies.map(({ status }) => status).sort(), [200, 409, 409, 409, 409, 409]);
});

test('tokens given at the same moment are all different, and stop at the limit', async () => {
  const doctor = await newDoctor({ bookingMode: 'token', maxTokens: 4 });
  const when = { kind: 'token', date: DAY, hoursId: doctor.hoursId };
  const bookings = await Promise.all(Array.from({ length: 6 }, () => visit(doctor.id, when)));
  const replies = await Promise.all(bookings.map((booking) => run('book_appointment', booking)));
  const given = replies.filter(({ status }) => status === 200).map(({ body }) => body.result.tokenNo);
  assert.deepEqual(given.sort(), [1, 2, 3, 4]);
  assert.equal((await slots(doctor.id))[0].tokensLeft, 0);

  // An emergency is still taken, and a cancelled number is never given to someone else.
  const urgent = await visit(doctor.id, when, { urgent: true });
  assert.equal((await ok('book_appointment', urgent)).tokenNo, 5);
  await ok('set_appointment_status', { id: urgent.id, version: 1, status: 'cancelled' });
  const first = replies.findIndex(({ status }) => status === 200);
  await ok('set_appointment_status', { id: bookings[first]!.id, version: 1, status: 'cancelled' });
  assert.equal((await ok('book_appointment', await visit(doctor.id, when))).tokenNo, 6);
});

test('only real, free, coming times can be booked', async () => {
  const doctor = await newDoctor();
  for (const when of [at('09:30'), at('10:10'), at('12:00'), at('10:00', '2090-01-05'), at('10:00', '2020-01-06')]) {
    assert.equal((await run('book_appointment', await visit(doctor.id, when))).status, 409, JSON.stringify(when));
  }
  const token = { kind: 'token', date: DAY, hoursId: doctor.hoursId };
  assert.equal((await run('book_appointment', await visit(doctor.id, token))).status, 409, 'no tokens here');
});

test('a patient is not booked twice with one doctor on one day', async () => {
  const doctor = await newDoctor();
  const first = await visit(doctor.id, at('10:00'));
  await ok('book_appointment', first);
  const again = await visit(doctor.id, at('11:00'), { patientId: first.patientId });
  assert.equal((await run('book_appointment', again)).status, 409);
});

test('moving frees the old time, and a visit can move within its own time', async () => {
  const doctor = await newDoctor();
  const other = await newDoctor({ bookingMode: 'token', maxTokens: 9 });
  const booking = await visit(doctor.id, at('10:00'));
  await ok('book_appointment', booking);
  await ok('move_appointment', { id: booking.id, version: 1, doctorId: doctor.id, when: at('11:30') });
  assert.deepEqual((await slots(doctor.id))[0].times, ['10:00', '10:30', '11:00']);
  await ok('move_appointment', { id: booking.id, version: 2, doctorId: doctor.id, when: at('11:30') });

  const when = { kind: 'token', date: DAY, hoursId: other.hoursId };
  await ok('move_appointment', { id: booking.id, version: 3, doctorId: other.id, when });
  const moved = await find(booking.id);
  assert.deepEqual([moved.doctor.id, moved.tokenNo, moved.startsAt], [other.id, 1, '10:00']);
  const stale = { id: booking.id, version: 3, doctorId: doctor.id, when: at('10:00') };
  assert.equal((await run('move_appointment', stale)).status, 409);
});

test('someone here now waits at once and goes through the visit step by step', async () => {
  const doctor = await newDoctor({ weekdays: EVERY_DAY, opensAt: '00:00', closesAt: '23:59', bookingMode: 'token', maxTokens: 50 });
  const booking = await visit(doctor.id, { kind: 'now' });
  assert.equal((await ok('book_appointment', booking)).tokenNo, 1);
  const { today, appointments } = (await read('/v1/appointments')).body;
  const listed = appointments.find(({ id }: { id: string }) => id === booking.id);
  assert.deepEqual([listed.date, listed.status, listed.walkIn], [today, 'arrived', true]);
  assert.match(listed.arrivedAt, /^\d\d:\d\d$/);

  const step = (version: number, status: string) => run('set_appointment_status', { id: booking.id, version, status });
  assert.equal((await step(1, 'booked')).status, 409, 'a walk-in was never expected');
  assert.equal((await step(1, 'with_doctor')).status, 200);
  assert.equal((await step(1, 'done')).status, 409, 'an old copy is refused');
  assert.equal((await step(2, 'done')).status, 200);
});

test('a walk-in waits beside the fixed times without blocking them', async () => {
  const doctor = await newDoctor();
  await ok('book_appointment', await visit(doctor.id, { kind: 'now' }));
  await ok('book_appointment', await visit(doctor.id, { kind: 'now' }));
  assert.equal((await slots(doctor.id))[0].times.length, 4);
});

test('nobody can arrive before the day of the visit', async () => {
  const doctor = await newDoctor();
  const booking = await visit(doctor.id, at('10:00'));
  await ok('book_appointment', booking);
  for (const status of ['arrived', 'no_show', 'done']) {
    assert.equal((await run('set_appointment_status', { id: booking.id, version: 1, status })).status, 409, status);
  }
});

test('a missed visit gives up its time and cannot take it back from someone else', async () => {
  const doctor = await newDoctor();
  const missed = await visit(doctor.id, at('10:00'));
  await ok('book_appointment', missed);
  await clinic.pool.query("UPDATE appointments SET status = 'no_show' WHERE id = $1", [missed.id]);
  await ok('book_appointment', await visit(doctor.id, at('10:00')));
  const back = await run('set_appointment_status', { id: missed.id, version: 1, status: 'booked' });
  assert.equal(back.status, 409);
  assert.match(back.body.error.message, /given to someone else/);
});

test('shorter hours and time off report the visits they no longer fit', async () => {
  const doctor = await newDoctor();
  await ok('book_appointment', await visit(doctor.id, at('10:00')));
  await ok('book_appointment', await visit(doctor.id, at('11:30')));
  const off = { id: uuidv7(), doctorId: doctor.id, firstDay: DAY, lastDay: DAY, fromTime: '11:00', toTime: '12:00', reason: null };
  assert.equal((await ok('add_time_off', off)).outsideHours, 1);
  assert.deepEqual((await slots(doctor.id))[0].times, ['10:30']);
  await ok('remove_time_off', { id: off.id });
  const hours = [{ id: doctor.hoursId, version: 1 }];
  assert.equal((await ok('remove_hours', { doctorId: doctor.id, hours })).outsideHours, 2);
});

test('tokens already given follow their session when its hours change', async () => {
  const doctor = await newDoctor({ bookingMode: 'token', maxTokens: 9 });
  const booking = await visit(doctor.id, { kind: 'token', date: DAY, hoursId: doctor.hoursId });
  await ok('book_appointment', booking);
  const change = {
    doctorId: doctor.id,
    replaces: [{ id: doctor.hoursId, version: 1 }],
    weekdays: [WEEKDAY],
    opensAt: '14:00',
    closesAt: '16:00',
    bookingMode: 'token',
    slotMinutes: 10,
    maxTokens: 9,
  };
  assert.equal((await ok('save_hours', change)).outsideHours, 0);
  assert.equal((await find(booking.id)).startsAt, '14:00');
});

test('a patient cannot read the clinic’s day, and a visit shows in the patient’s record and the log', async () => {
  const doctor = await newDoctor();
  const booking = await visit(doctor.id, at('10:00'));
  await ok('book_appointment', booking);
  const { appointments } = (await read(`/v1/patients/${booking.patientId}/appointments`)).body;
  assert.deepEqual(appointments.map(({ id }: { id: string }) => id), [booking.id]);

  await clinic.addUser('+919855000002', { isOwner: true });
  const owner = (await clinic.signIn('+919855000002')).accessToken;
  const { entries } = (await clinic.call('GET', '/v1/audit?limit=1', { token: owner })).body;
  assert.deepEqual([entries[0].action, entries[0].aboutName], ['appointment.booked', 'Asha']);

  const phone = '+919855000003';
  await clinic.call('POST', '/v1/patient-auth/code', { body: { phone } });
  const code = clinic.sent.at(-1)!.code;
  const signedIn = await clinic.call('POST', '/v1/patient-auth/verify', { body: { phone, code, deviceName: 'x', name: 'P' } });
  assert.equal(signedIn.status, 200, JSON.stringify(signedIn.body));
  const patientToken = signedIn.body.tokens.accessToken;
  await clinic.acceptTerms(patientToken);
  assert.equal((await clinic.call('GET', '/v1/appointments', { token: patientToken })).status, 403);
});

test('a patient who is still expected cannot be removed, and a doctor who leaves reports their visits', async () => {
  const doctor = await newDoctor();
  const booking = await visit(doctor.id, at('10:00'));
  await ok('book_appointment', booking);
  const details = { fullName: 'Asha', phone: null, birthYear: null, gender: null, allergies: [], whatsappOk: false };
  const remove = { id: booking.patientId, version: 1, archived: true, details };
  assert.equal((await run('update_patient', remove)).status, 409);

  await clinic.addUser('+919855000004', { isOwner: true });
  const owner = (await clinic.signIn('+919855000004')).accessToken;
  const profile = { name: 'Doctor', isOwner: false, isDoctor: true, isReception: false, specialty: 'general', registrationNo: 'R1' };
  const left = await run('update_staff', { id: doctor.id, version: 1, active: false, profile }, owner);
  assert.equal(left.status, 200, JSON.stringify(left.body));
  assert.equal(left.body.result.outsideHours, 1);

  await ok('set_appointment_status', { id: booking.id, version: 1, status: 'cancelled' });
  await ok('update_patient', remove);
});
