// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import assert from 'node:assert/strict';
import { after, before, beforeEach, test } from 'node:test';
import { addDays, uuidv7 } from '@clinic/shared';
import { deliverDue } from '../src/modules/messages/delivery.ts';
import { notifyDue, readReceipts } from '../src/modules/notifications/delivery.ts';
import type { OutgoingPush, PushResult, PushSender } from '../src/push/sender.ts';
import { createClinic, type Reply, type TestClinic } from './clinic.ts';

let clinic: TestClinic;
let reception: string;
let doctor: string;
let doctorId: string;
let today: string;
let phones = 0;
const newPhone = () => `+9198770${String((phones += 1)).padStart(5, '0')}`;
const pushToken = (name: string) => `ExponentPushToken[${name}]`;

before(async () => {
  clinic = await createClinic();
  // About noon at the clinic whenever the tests run, so that "today" has room on both sides.
  const ahead = 12 - new Date().getUTCHours();
  await clinic.pool.query('UPDATE clinic_settings SET timezone = $1', [`Etc/GMT${ahead > 0 ? '-' : '+'}${Math.abs(ahead)}`]);
  await clinic.addUser('+919877900001', { isReception: true });
  reception = (await clinic.signIn('+919877900001')).accessToken;
  doctorId = await clinic.addUser('+919877900002', { isDoctor: true });
  doctor = (await clinic.signIn('+919877900002')).accessToken;
  const hours = { opensAt: '00:00', closesAt: '23:59', bookingMode: 'token', slotMinutes: 10, maxTokens: 90 };
  ok(await staff('save_hours', { doctorId, replaces: [], weekdays: [0, 1, 2, 3, 4, 5, 6], ...hours }));
  today = ok(await clinic.call('GET', '/v1/appointments', { token: reception })).today;
});
beforeEach(async () => {
  await clinic.pool.query("UPDATE messages SET status = 'skipped' WHERE status IN ('queued', 'sending')");
  await clinic.pool.query("UPDATE notifications SET status = 'skipped' WHERE status IN ('queued', 'sending')");
  await clinic.pool.query("UPDATE appointments SET status = 'cancelled'");
  await clinic.pool.query('UPDATE devices SET push_token = NULL');
});
after(() => clinic.close());

const change = (path: string, token: string) => (type: string, input: object) =>
  clinic.call('POST', path, { token, body: { id: uuidv7(), type, input } });
const staff = (type: string, input: object) => change('/v1/operations', reception)(type, input);
const asDoctor = (type: string, input: object) => change('/v1/operations', doctor)(type, input);
function ok(reply: Reply): any {
  assert.equal(reply.status, 200, JSON.stringify(reply.body));
  return reply.body.result ?? reply.body;
}
const register = async (token: string, value: string | null) =>
  ok(await clinic.call('POST', '/v1/devices/push-token', { token, body: { token: value } }));

/** A patient who signed in to the app with notifications on. */
async function newPatient(name: string, { confirmed = true, whatsappOk = true, app = true } = {}) {
  const phone = newPhone();
  const { accessToken: token } = await clinic.signInPatient(phone);
  const details = { fullName: 'Asif Khan', birthYear: 1990, gender: 'male', whatsappOk };
  const { id } = ok(await change('/v1/me/operations', token)('add_person', { id: uuidv7(), relation: 'self', details }));
  if (confirmed) {
    await clinic.pool.query('UPDATE patients SET access_confirmed_at = now(), access_confirmed_by = $2 WHERE id = $1', [id, doctorId]);
  }
  if (app) await register(token, pushToken(name));
  return { id, phone, token, mine: change('/v1/me/operations', token) };
}

async function when(date: string) {
  const { doctors } = ok(await clinic.call('GET', '/v1/doctors', { token: reception }));
  const { hours } = doctors.find(({ id }: { id: string }) => id === doctorId);
  return { kind: 'token', date, hoursId: hours.find(({ weekday }: { weekday: number }) => weekday === new Date(date).getUTCDay()).id };
}
async function book(patientId: string, date: string): Promise<string> {
  const id = uuidv7();
  ok(await staff('book_appointment', { id, patientId, doctorId, when: await when(date), reason: null, urgent: false }));
  return id;
}

/** Takes down what goes out, and answers each phone as told. */
function phonesAnswering(answer: (message: OutgoingPush) => PushResult = () => ({ outcome: 'sent', ticketId: null })) {
  const shown: OutgoingPush[] = [];
  const push: PushSender = {
    send: async (messages) => {
      shown.push(...messages);
      return messages.map(answer);
    },
    findReceipts: async () => [],
  };
  return { push, shown };
}
const skipWaits = (table: 'messages' | 'notifications') =>
  clinic.pool.query(`UPDATE ${table} SET next_try_at = now() WHERE status = 'queued'`);

/** Sends all waiting visit news, and says who got it where. */
async function deliverNews(answer?: (message: OutgoingPush) => PushResult) {
  await skipWaits('messages');
  const { push, shown } = phonesAnswering(answer);
  const written: string[] = [];
  await deliverDue(clinic.pool, {
    push,
    whatsApp: async ({ to }) => {
      written.push(to);
      return { outcome: 'sent', providerId: null };
    },
  });
  return { shown, written };
}
async function notifyAll(answer?: (message: OutgoingPush) => PushResult): Promise<OutgoingPush[]> {
  await skipWaits('notifications');
  const { push, shown } = phonesAnswering(answer);
  await notifyDue(clinic.pool, push);
  return shown;
}
const tokenOf = async (token: string) =>
  (await clinic.pool.query('SELECT count(*) AS count FROM devices WHERE push_token = $1', [pushToken(token)])).rows[0].count;

test('visit news goes to the app, and to WhatsApp only for those without it', async () => {
  const withApp = await newPatient('with-app');
  const without = await newPatient('without', { app: false });
  const onlyApp = await newPatient('only-app', { whatsappOk: false });
  const visit = await book(withApp.id, addDays(today, 3));
  await book(without.id, addDays(today, 3));
  await book(onlyApp.id, addDays(today, 3));
  const { shown, written } = await deliverNews();
  assert.deepEqual(shown.map(({ token }) => token).sort(), [pushToken('only-app'), pushToken('with-app')]);
  assert.deepEqual(written, [without.phone]);
  const { title, body, link } = shown.find(({ token }) => token === pushToken('with-app'))!;
  assert.equal(title, 'Test Clinic');
  assert.match(body, /^Your visit with Test person is booked for \w+ \d+ \w+, token \d+, from 12:00 AM\.$/);
  assert.equal(link, `/my/visits/${visit}`);
  const { rows } = await clinic.pool.query('SELECT status, channel, body FROM messages WHERE appointment_id = $1', [visit]);
  assert.deepEqual(rows, [{ status: 'sent', channel: 'app', body }]);
});

test('a phone without the app is forgotten and WhatsApp takes over', async () => {
  const patient = await newPatient('removed');
  await book(patient.id, addDays(today, 3));
  assert.deepEqual((await deliverNews(() => ({ outcome: 'gone' }))).written, [patient.phone]);
  assert.equal(await tokenOf('removed'), 0);
});

test('without a clear answer the same notification is tried again, never WhatsApp', async () => {
  const patient = await newPatient('silent');
  await book(patient.id, addDays(today, 3));
  const first = await deliverNews(() => ({ outcome: 'unknown' }));
  const second = await deliverNews();
  assert.deepEqual([first.written, second.written], [[], []]);
  assert.deepEqual([second.shown.length, second.shown[0]!.id], [1, first.shown[0]!.id]);
});

test('documents shared together are one notification, without saying what they are', async () => {
  const patient = await newPatient('documents');
  const files: string[] = [];
  for (let count = 0; count < 3; count += 1) {
    const id = uuidv7();
    await clinic.pool.query(
      `INSERT INTO files (id, patient_id, kind, title, storage_key, mime, bytes, sha256, uploaded_by)
       VALUES ($1, $2, 'report', 'HIV test', $3, 'image/png', 1, '\\x00', $4)`,
      [id, patient.id, id, doctorId],
    );
    files.push(id);
    ok(await asDoctor('share_file', { id, shared: true }));
  }
  const shown = await notifyAll();
  assert.deepEqual(shown.map(({ body, link }) => [body, link]), [
    ['You have a new document. Open the app to see it.', `/my/people/${patient.id}`],
  ]);
  // Shared by mistake and taken back at once.
  ok(await asDoctor('share_file', { id: files[0], shared: false }));
  ok(await asDoctor('share_file', { id: files[0], shared: true }));
  ok(await asDoctor('share_file', { id: files[0], shared: false }));
  assert.deepEqual(await notifyAll(), []);
});

test('nobody hears about records before the clinic has confirmed them', async () => {
  const [stranger, known] = [await newPatient('stranger', { confirmed: false }), await newPatient('known')];
  const serviceId = uuidv7();
  await clinic.pool.query("INSERT INTO services (id, title, default_price, specialty) VALUES ($1, 'Test check-up', 50000, 'general')", [serviceId]);
  const bills: string[] = [];
  for (const { id: patientId } of [stranger, known]) {
    const id = uuidv7();
    bills.push(id);
    ok(await staff('add_bill', { id, patientId, lines: [{ kind: 'service', serviceId, quantity: 1 }], discount: 0, expectedTotal: 50000 }));
  }
  assert.deepEqual((await notifyAll()).map(({ token, link }) => [token, link]), [
    [pushToken('known'), `/my/people/${known.id}/money/${bills[1]}`],
  ]);
});

test('the next patients hear once that their turn is near', async () => {
  const people = [];
  for (const name of ['one', 'two', 'three', 'four']) people.push(await newPatient(name));
  const visits: string[] = [];
  for (const { id } of people) visits.push(await book(id, today));
  const move = async (index: number, version: number, status: string) =>
    ok(await staff('set_appointment_status', { id: visits[index], version, status }));
  await move(0, 1, 'arrived');
  assert.deepEqual(await notifyAll(), []);
  await move(0, 2, 'with_doctor');
  const told = await notifyAll();
  assert.deepEqual(told.map(({ token, body }) => [token, body]).sort(), [
    [pushToken('three'), 'Your turn is near. 2 people are before you.'],
    [pushToken('two'), 'Your turn is near. 1 person is before you.'],
  ]);
  await move(0, 3, 'done');
  assert.deepEqual((await notifyAll()).map(({ token, link }) => [token, link]), [[pushToken('four'), `/my/visits/${visits[3]}`]]);
});

test('the front desk hears of requests and cancelled visits, without names', async () => {
  await register(reception, pushToken('desk'));
  await register(doctor, pushToken('doctor'));
  const stranger = await newPatient('asker', { confirmed: false });
  const id = uuidv7();
  ok(await stranger.mine('book_visit', { id, personId: stranger.id, doctorId, when: await when(addDays(today, 5)), reason: 'Check-up' }));
  assert.deepEqual((await notifyAll()).map(({ token, title, body, link }) => [token, title, body, link]), [
    [pushToken('desk'), 'New booking request', 'Someone asked for a visit in the app.', `/appointments/${id}`],
  ]);
  ok(await stranger.mine('cancel_visit', { id, version: 1 }));
  assert.deepEqual(await notifyAll(), []);

  const known = await newPatient('canceller');
  const booked = uuidv7();
  ok(await known.mine('book_visit', { id: booked, personId: known.id, doctorId, when: await when(addDays(today, 5)), reason: null }));
  ok(await known.mine('cancel_visit', { id: booked, version: 1 }));
  assert.deepEqual((await notifyAll()).map(({ token, title }) => [token, title]), [[pushToken('desk'), 'Visit cancelled']]);
});

test('a phone belongs to whoever signed in last, and to nobody after signing out', async () => {
  const [first, second] = [await newPatient('shared'), await newPatient('other')];
  await register(second.token, pushToken('shared'));
  assert.equal(await tokenOf('shared'), 1);
  await book(first.id, addDays(today, 3));
  assert.deepEqual(await deliverNews(), { shown: [], written: [first.phone] });
  ok(await clinic.call('POST', '/v1/auth/logout', { token: second.token }));
  assert.equal(await tokenOf('shared'), 0);

  await register(first.token, pushToken('shared'));
  await register(first.token, null);
  assert.equal(await tokenOf('shared'), 0);
  const wrong = await clinic.call('POST', '/v1/devices/push-token', { token: first.token, body: { token: 'something' } });
  assert.equal(wrong.status, 400);
  assert.equal((await clinic.call('POST', '/v1/devices/push-token', { body: { token: null } })).status, 401);
});

test('a refused notification waits, and is given up once it is no use', async () => {
  await register(reception, pushToken('desk'));
  const known = await newPatient('later');
  const id = uuidv7();
  ok(await known.mine('book_visit', { id, personId: known.id, doctorId, when: await when(addDays(today, 5)), reason: null }));
  ok(await known.mine('cancel_visit', { id, version: 1 }));
  assert.equal((await notifyAll(() => ({ outcome: 'refused', retry: true, error: 'Expo answered 503' }))).length, 1);
  const { push, shown } = phonesAnswering();
  assert.equal(await notifyDue(clinic.pool, push), 0);
  await clinic.pool.query("UPDATE notifications SET expires_at = now() WHERE status = 'queued'");
  assert.deepEqual([await notifyAll(), shown], [[], []]);
  const { rows } = await clinic.pool.query('SELECT status, error FROM notifications WHERE source_id = $1', [id]);
  assert.deepEqual(rows, [{ status: 'skipped', error: 'Expo answered 503' }]);
});

test('a phone that turns out to be gone is forgotten when its receipt comes', async () => {
  const patient = await newPatient('ticket');
  await book(patient.id, addDays(today, 3));
  await deliverNews(() => ({ outcome: 'sent', ticketId: 'ticket-1' }));
  const push: PushSender = {
    send: async () => assert.fail('nothing to send'),
    findReceipts: async (ids) => ids.map((ticketId) => ({ ticketId, gone: true, error: null })),
  };
  const log = { warn: () => {} };
  await readReceipts(clinic.pool, push, log);
  assert.equal(await tokenOf('ticket'), 1);
  await clinic.pool.query('DELETE FROM push_tickets');
  await clinic.pool.query("INSERT INTO push_tickets (id, token, sent_at) VALUES ('ticket-1', $1, now() - interval '16 minutes')", [
    pushToken('ticket'),
  ]);
  await readReceipts(clinic.pool, push, log);
  assert.equal(await tokenOf('ticket'), 0);
  assert.equal((await clinic.pool.query('SELECT count(*) AS count FROM push_tickets')).rows[0].count, 0);
});
