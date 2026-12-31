// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { after, before, beforeEach, test } from 'node:test';
import { addDays, uuidv7 } from '@clinic/shared';
import { deliverDue } from '../src/modules/messages/delivery.ts';
import { queueReminders } from '../src/modules/messages/messages.service.ts';
import type { PushSender } from '../src/push/sender.ts';
import type { OutgoingTemplate, SendResult } from '../src/whatsapp/sender.ts';
import { createClinic, type Reply, type TestClinic } from './clinic.ts';

const APP_SECRET = 'app-secret';
const VERIFY_TOKEN = 'a-long-verify-token';

let clinic: TestClinic;
let reception: string;
let today: string;
let phones = 0;
const newPhone = () => `+9198660${String((phones += 1)).padStart(5, '0')}`;

/** Hours ahead of UTC where it is about noon now. The clinic is put there, so these tests pass at any hour. */
const NOON = 12 - new Date().getUTCHours();
// "Etc/GMT-5" is five hours ahead.
const setHoursAhead = (hours: number) =>
  clinic.pool.query('UPDATE clinic_settings SET timezone = $1', [`Etc/GMT${hours > 0 ? '-' : '+'}${Math.abs(hours)}`]);

before(async () => {
  clinic = await createClinic({ WHATSAPP_APP_SECRET: APP_SECRET, WHATSAPP_VERIFY_TOKEN: VERIFY_TOKEN });
  await setHoursAhead(NOON);
  await clinic.addUser('+919866900001', { isReception: true });
  reception = (await clinic.signIn('+919866900001')).accessToken;
  today = ok(await clinic.call('GET', '/v1/appointments', { token: reception })).today;
});
// Each test starts with no visits and nothing waiting to be sent.
beforeEach(async () => {
  await clinic.pool.query("UPDATE messages SET status = 'skipped' WHERE status IN ('queued', 'sending')");
  await clinic.pool.query("UPDATE appointments SET status = 'cancelled'");
});
after(() => clinic.close());

const staff = (type: string, input: object) =>
  clinic.call('POST', '/v1/operations', { token: reception, body: { id: uuidv7(), type, input } });
function ok(reply: Reply): any {
  assert.equal(reply.status, 200, JSON.stringify(reply.body));
  return reply.body.result ?? reply.body;
}

async function newDoctor(): Promise<string> {
  const id = await clinic.addUser(newPhone(), { isDoctor: true });
  const hours = { opensAt: '00:00', closesAt: '23:59', bookingMode: 'token', slotMinutes: 10, maxTokens: 50 };
  ok(await staff('save_hours', { doctorId: id, replaces: [], weekdays: [0, 1, 2, 3, 4, 5, 6], ...hours }));
  return id;
}

/** Books a token for a new patient, as if it was done the day before. */
async function book(doctorId: string, date: string, { whatsappOk = true, bookedToday = false, keepNews = false } = {}) {
  const phone = newPhone();
  const patientId = uuidv7();
  const details = { fullName: 'Meera Pillai', phone, birthYear: null, gender: null, allergies: [], whatsappOk };
  ok(await staff('add_patient', { id: patientId, details }));
  const id = uuidv7();
  const { doctors } = ok(await clinic.call('GET', '/v1/doctors', { token: reception }));
  const { hours } = doctors.find((doctor: { id: string }) => doctor.id === doctorId);
  const hoursId = hours.find(({ weekday }: { weekday: number }) => weekday === new Date(date).getUTCDay()).id;
  ok(await staff('book_appointment', { id, patientId, doctorId, when: { kind: 'token', date, hoursId }, reason: null, urgent: false }));
  if (!bookedToday) await clinic.pool.query("UPDATE appointments SET created_at = now() - interval '1 day' WHERE id = $1", [id]);
  // Most tests are about other messages than the one for the booking itself.
  if (!keepNews) await clinic.pool.query("UPDATE messages SET status = 'skipped' WHERE appointment_id = $1", [id]);
  return { id, phone, patientId, hoursId };
}

/** Everything about a visit except that it was booked. */
const messagesOf = async (appointmentId: string) =>
  (await clinic.pool.query("SELECT * FROM messages WHERE appointment_id = $1 AND kind <> 'visit_booked' ORDER BY created_at, id", [appointmentId])).rows;
const skipWaits = () => clinic.pool.query("UPDATE messages SET next_try_at = now() WHERE status = 'queued'");

/** Nobody in these tests has the app. */
const noPush: PushSender = { send: async () => assert.fail('no app'), findReceipts: async () => [] };

/** Sends what is due through a stand-in that gives this answer each time. */
async function deliver(answer?: SendResult): Promise<OutgoingTemplate[]> {
  await skipWaits();
  const out: OutgoingTemplate[] = [];
  await deliverDue(clinic.pool, {
    push: noPush,
    whatsApp: async (message) => {
      out.push(message);
      return answer ?? { outcome: 'sent', providerId: `wamid.${uuidv7()}` };
    },
  });
  return out;
}

test('tomorrow’s patients get one reminder, however often the check runs', async () => {
  const doctor = await newDoctor();
  const tomorrow = addDays(today, 1);
  const due = await book(doctor, tomorrow);
  const quiet = [
    await book(doctor, tomorrow, { whatsappOk: false }),
    await book(doctor, tomorrow, { bookedToday: true }),
    await book(doctor, addDays(today, 2)),
  ];
  assert.equal(await queueReminders(clinic.pool), 1);
  assert.equal(await queueReminders(clinic.pool), 0);
  const [message] = await messagesOf(due.id);
  assert.match(message.body, /^Hello Meera Pillai, .* visit to Test Clinic with Test person on \w+ \d+ \w+, token 1, from 12:00 AM\./);
  for (const { id } of quiet) assert.deepEqual(await messagesOf(id), []);

  const out = await deliver();
  assert.deepEqual([out.length, out[0]!.to, out[0]!.reference, out[0]!.template.name], [1, due.phone, message.id, 'visit_reminder_v1']);
  assert.equal((await messagesOf(due.id))[0].status, 'sent');
  assert.deepEqual(await deliver(), []);
});

test('no reminder goes out at night', async () => {
  const visit = await book(await newDoctor(), addDays(today, 1));
  // Two in the morning, or ten in the evening where the first does not exist.
  await setHoursAhead(NOON >= -2 ? NOON - 10 : NOON + 10);
  const queued = await queueReminders(clinic.pool);
  await setHoursAhead(NOON);
  assert.equal(queued, 0);
  assert.deepEqual(await messagesOf(visit.id), []);
});

test('a reminder is dropped when the visit is cancelled or the patient says no to WhatsApp', async () => {
  const doctor = await newDoctor();
  const cancelled = await book(doctor, addDays(today, 1));
  const refused = await book(doctor, addDays(today, 1));
  assert.equal(await queueReminders(clinic.pool), 2);
  ok(await staff('set_appointment_status', { id: cancelled.id, version: 1, status: 'cancelled' }));
  await clinic.pool.query('UPDATE patients SET whatsapp_ok = false WHERE id = $1', [refused.patientId]);
  assert.deepEqual((await deliver()).map(({ to, template }) => [to, template.name]), [[cancelled.phone, 'visit_cancelled_v1']]);
  for (const { id } of [cancelled, refused]) {
    const [reminder] = await messagesOf(id);
    assert.deepEqual([reminder.kind, reminder.status], ['visit_reminder', 'skipped']);
  }
});

test('a patient hears when staff book, move and cancel a visit, but only the latest news', async () => {
  const doctor = await newDoctor();
  const visit = await book(doctor, addDays(today, 3), { keepNews: true });
  const [booked, ...rest] = await deliver();
  assert.deepEqual([booked!.template.name, booked!.to, rest.length], ['visit_booked_v1', visit.phone, 0]);
  assert.match(booked!.template.params[3]!, /, token 1, from 12:00 AM$/);

  const otherDay = addDays(today, 10);
  const move = (version: number, date: string) =>
    staff('move_appointment', { id: visit.id, version, doctorId: doctor, when: { kind: 'token', date, hoursId: visit.hoursId } });
  // The weekday stays the same, so the same session applies.
  ok(await move(1, otherDay));
  ok(await move(2, addDays(today, 17)));
  const moved = await deliver();
  assert.deepEqual(moved.map(({ template }) => template.name), ['visit_moved_v1']);
  assert.notEqual(moved[0]!.template.params[3], booked!.template.params[3]);

  ok(await move(3, otherDay));
  ok(await staff('set_appointment_status', { id: visit.id, version: 4, status: 'cancelled' }));
  const cancelled = await deliver();
  assert.deepEqual(cancelled.map(({ template }) => template.name), ['visit_cancelled_v1']);
  assert.match((await messagesOf(visit.id)).at(-1).body, /has been cancelled\. To book another time, please call \+91 98000 00000\./);
});

test('someone already at the clinic gets no booking news', async () => {
  const doctor = await newDoctor();
  const patientId = (await book(doctor, today)).patientId;
  const other = await newDoctor();
  const id = uuidv7();
  ok(await staff('book_appointment', { id, patientId, doctorId: other, when: { kind: 'now' }, reason: null, urgent: false }));
  ok(await staff('set_appointment_status', { id, version: 1, status: 'cancelled' }));
  assert.deepEqual(await deliver(), []);
});

test('a request from the app is answered once the clinic says yes, and patients’ own changes stay quiet', async () => {
  const doctor = await newDoctor();
  const phone = newPhone();
  const { accessToken: token } = await clinic.signInPatient(phone);
  const mine = (type: string, input: object) => clinic.call('POST', '/v1/me/operations', { token, body: { id: uuidv7(), type, input } });
  const details = { fullName: 'Asif Khan', birthYear: 1990, gender: 'male', whatsappOk: true };
  const { id: personId } = ok(await mine('add_person', { id: uuidv7(), relation: 'self', details }));
  const { doctors } = ok(await clinic.call('GET', '/v1/doctors', { token: reception }));
  const date = addDays(today, 5);
  const { hours } = doctors.find((one: { id: string }) => one.id === doctor);
  const hoursId = hours.find(({ weekday }: { weekday: number }) => weekday === new Date(date).getUTCDay()).id;
  const id = uuidv7();
  const visit = ok(await mine('book_visit', { id, personId, doctorId: doctor, when: { kind: 'token', date, hoursId }, reason: 'Check-up' }));
  assert.equal(visit.status, 'requested');
  assert.deepEqual(await deliver(), []);
  ok(await staff('set_appointment_status', { id, version: 1, status: 'booked' }));
  assert.deepEqual((await deliver()).map(({ to, template }) => [to, template.name]), [[phone, 'visit_booked_v1']]);
  ok(await mine('cancel_visit', { id, version: 2 }));
  assert.deepEqual(await deliver(), []);
});

test('patients on their way hear of a delay, of changes to it, and of its end', async () => {
  const doctor = await newDoctor();
  const coming = await book(doctor, today);
  const here = await book(doctor, today);
  const later = await book(doctor, addDays(today, 1));
  ok(await staff('set_appointment_status', { id: here.id, version: 1, status: 'arrived' }));
  const late = (minutes: number) => staff('set_delay', { doctorId: doctor, minutes });
  const sentText = async () => (await deliver()).map(({ template }) => [template.name, template.params[3]]);

  // A wrong tap corrected at once reaches nobody.
  ok(await late(90));
  ok(await late(0));
  assert.deepEqual(await sentText(), []);

  ok(await late(120));
  ok(await late(45));
  ok(await late(45));
  assert.deepEqual(await sentText(), [['doctor_late_v1', '45 minutes']]);
  ok(await late(20));
  assert.deepEqual(await sentText(), [['doctor_late_v1', '20 minutes']]);
  ok(await late(0));
  assert.deepEqual((await sentText()).map(([name]) => name), ['doctor_on_time_v1']);
  ok(await late(0));
  assert.deepEqual(await sentText(), []);
  for (const { id } of [here, later]) assert.deepEqual(await messagesOf(id), []);
  assert.ok((await messagesOf(coming.id)).every(({ sent_by }) => sent_by));
});

test('a refusal is tried again later, but not when it is final or nobody answered', async () => {
  const doctor = await newDoctor();
  const visit = await book(doctor, addDays(today, 1));
  const statusNow = async () => (await messagesOf(visit.id)).at(-1);
  await queueReminders(clinic.pool);

  assert.equal((await deliver({ outcome: 'refused', retry: true, error: '4: limit' })).length, 1);
  const waiting = await statusNow();
  assert.equal(waiting.status, 'queued');
  assert.ok(waiting.next_try_at > new Date());
  assert.equal(await deliverDue(clinic.pool, { push: noPush, whatsApp: async () => assert.fail('too early') }), 0);
  assert.equal((await deliver({ outcome: 'unknown' })).length, 1);
  assert.deepEqual([(await statusNow()).status, (await statusNow()).error], ['failed', 'no_answer']);
  assert.deepEqual(await deliver(), []);

  const other = await book(doctor, addDays(today, 1));
  await queueReminders(clinic.pool);
  await deliver({ outcome: 'refused', retry: false, error: '131026: undeliverable' });
  assert.equal((await messagesOf(other.id))[0].status, 'failed');
});

test('it gives up after six tries', async () => {
  const visit = await book(await newDoctor(), addDays(today, 1));
  await queueReminders(clinic.pool);
  let tries = 0;
  while ((await deliver({ outcome: 'refused', retry: true, error: '4: limit' })).length > 0) tries += 1;
  assert.equal(tries, 6);
  assert.equal((await messagesOf(visit.id))[0].status, 'failed');
});

test('two workers never send the same message, and a cut-off one is not repeated', async () => {
  const doctor = await newDoctor();
  for (let count = 0; count < 6; count += 1) await book(doctor, addDays(today, 1));
  await queueReminders(clinic.pool);
  const seen: string[] = [];
  const send = async ({ reference }: OutgoingTemplate): Promise<SendResult> => {
    seen.push(reference!);
    return { outcome: 'sent', providerId: null };
  };
  await Promise.all([1, 2, 3].map(() => deliverDue(clinic.pool, { push: noPush, whatsApp: send })));
  assert.deepEqual([seen.length, new Set(seen).size], [6, 6]);

  const cut = await book(doctor, addDays(today, 1));
  await queueReminders(clinic.pool);
  await clinic.pool.query("UPDATE messages SET status = 'sending', updated_at = now() - interval '6 minutes' WHERE appointment_id = $1", [cut.id]);
  assert.deepEqual(await deliver(), []);
  assert.equal((await messagesOf(cut.id))[0].error, 'no_answer');
});

test('delivery reports need a signature and only move a message forward', async () => {
  const visit = await book(await newDoctor(), addDays(today, 1));
  await queueReminders(clinic.pool);
  await deliver({ outcome: 'sent', providerId: 'wamid.one' });
  const [{ id: messageId }] = await messagesOf(visit.id);
  const report = async (status: string, { secret = APP_SECRET, id = 'wamid.one' } = {}) => {
    const errors = status === 'failed' ? [{ code: 131026, title: 'Undeliverable' }] : undefined;
    const statuses = [{ id, status, biz_opaque_callback_data: messageId, errors }];
    const payload = JSON.stringify({ object: 'whatsapp_business_account', entry: [{ id: '1', changes: [{ field: 'messages', value: { statuses } }] }] });
    const signature = createHmac('sha256', secret).update(payload).digest('hex');
    const headers = { 'content-type': 'application/json', 'x-hub-signature-256': `sha256=${signature}` };
    return (await clinic.app.inject({ method: 'POST', url: '/v1/webhooks/whatsapp', headers, payload })).statusCode;
  };
  const statusNow = async () => (await messagesOf(visit.id))[0].status;

  assert.equal(await report('read', { secret: 'wrong' }), 403);
  assert.equal(await statusNow(), 'sent');
  assert.equal(await report('read'), 200);
  assert.equal(await report('delivered'), 200);
  assert.equal(await report('failed'), 200);
  assert.equal(await statusNow(), 'read');

  // A message nobody answered for turns out to have arrived.
  await clinic.pool.query("UPDATE messages SET status = 'failed', error = 'no_answer', provider_id = NULL WHERE id = $1", [messageId]);
  assert.equal(await report('delivered', { id: 'wamid.two' }), 200);
  const [row] = await messagesOf(visit.id);
  assert.deepEqual([row.status, row.provider_id, row.error], ['delivered', 'wamid.two', null]);
});

test('Meta can confirm the address only with the right token', async () => {
  const check = (token: string) =>
    clinic.app.inject({ url: `/v1/webhooks/whatsapp?hub.mode=subscribe&hub.verify_token=${token}&hub.challenge=12345` });
  assert.equal((await check(VERIFY_TOKEN)).body, '12345');
  assert.equal((await check('wrong')).statusCode, 403);
});
