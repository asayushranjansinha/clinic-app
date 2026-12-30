// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { addDays, uuidv7 } from '@clinic/shared';
import { expireRequests } from '../src/modules/appointments/expiry.ts';
import { createClinic, type Reply, type TestClinic } from './clinic.ts';

const EVERY_DAY = [0, 1, 2, 3, 4, 5, 6];

let clinic: TestClinic;
let reception: string;
let today: string;
let phones = 0;

const newPhone = () => `+9198770${String((phones += 1)).padStart(5, '0')}`;

before(async () => {
  clinic = await createClinic();
  await clinic.addUser('+919855000001', { isReception: true });
  reception = (await clinic.signIn('+919855000001')).accessToken;
  today = (await staffRead('/v1/appointments')).body.today;
});
after(() => clinic.close());

const staff = (type: string, input: object) =>
  clinic.call('POST', '/v1/operations', { token: reception, body: { id: uuidv7(), type, input } });
const staffRead = (url: string) => clinic.call('GET', url, { token: reception });
const mine = (token: string, type: string, input: object, id = uuidv7()) =>
  clinic.call('POST', '/v1/me/operations', { token, body: { id, type, input } });
const read = (token: string, url: string) => clinic.call('GET', url, { token });

function ok(reply: Reply): any {
  assert.equal(reply.status, 200, JSON.stringify(reply.body));
  return reply.body.result ?? reply.body;
}
function refused(status: number, reply: Reply, message?: RegExp): void {
  assert.equal(reply.status, status, JSON.stringify(reply.body));
  if (message) assert.match(reply.body.error.message, message);
}

async function newDoctor(changes: object = {}): Promise<{ id: string; hoursId: string }> {
  const id = await clinic.addUser(newPhone(), { isDoctor: true });
  const hours = { opensAt: '10:00', closesAt: '12:00', bookingMode: 'time', slotMinutes: 30, maxTokens: null };
  ok(await staff('save_hours', { doctorId: id, replaces: [], weekdays: EVERY_DAY, ...hours, ...changes }));
  const { doctors } = (await staffRead('/v1/doctors')).body;
  return { id, hoursId: doctors.find((doctor: { id: string }) => doctor.id === id).hours[0].id };
}

const details = (fullName: string) => ({ fullName, birthYear: 1990, gender: 'female', whatsappOk: true });

async function newLogin(name = 'Meera Pillai'): Promise<{ phone: string; token: string; person: string }> {
  const phone = newPhone();
  const { accessToken: token } = await clinic.signInPatient(phone);
  return { phone, token, person: await addPerson(token, name, 'self') };
}
async function addPerson(token: string, name: string, relation = 'child'): Promise<string> {
  return ok(await mine(token, 'add_person', { id: uuidv7(), relation, details: details(name) })).id;
}
async function newRecord(fullName: string, phone: string | null = null, allergies: string[] = []): Promise<string> {
  const record = { fullName, phone, birthYear: null, gender: null, allergies, whatsappOk: false };
  return ok(await staff('add_patient', { id: uuidv7(), details: record })).id;
}
const booking = (personId: string, doctorId: string, time = '10:00', date = addDays(today, 5)) => ({
  id: uuidv7(),
  personId,
  doctorId,
  when: { kind: 'time', date, time },
  reason: 'Check-up',
});
const visitsOf = async (token: string) => ok(await read(token, '/v1/me/visits')).visits;
const peopleOf = async (token: string) => ok(await read(token, '/v1/me/people')).people;

test('neither side can use the other side’s routes', async () => {
  const { token, person } = await newLogin();
  for (const url of ['/v1/appointments', '/v1/requests', `/v1/patients/${person}`, `/v1/patients/${person}/access`]) {
    refused(403, await read(token, url));
  }
  refused(403, await clinic.call('POST', '/v1/operations', {
    token,
    body: { id: uuidv7(), type: 'confirm_access', input: { patientId: person } },
  }));
  for (const url of ['/v1/me/people', '/v1/me/visits', '/v1/me/doctors']) refused(403, await staffRead(url));
  refused(403, await mine(reception, 'add_person', { id: uuidv7(), relation: 'self', details: details('X') }));
  // A staff change is not even known on the patient side.
  refused(400, await mine(token, 'confirm_access', { patientId: person }));
});

test('nobody reaches a person or a visit of another login', async () => {
  const doctor = await newDoctor();
  const a = await newLogin('Asha');
  const b = await newLogin('Bina');
  const visit = booking(a.person, doctor.id);
  ok(await mine(a.token, 'book_visit', visit));

  assert.deepEqual((await peopleOf(b.token)).map((p: { fullName: string }) => p.fullName), ['Bina']);
  assert.deepEqual(await visitsOf(b.token), []);
  refused(404, await read(b.token, `/v1/me/visits/${visit.id}/queue`));
  refused(404, await mine(b.token, 'cancel_visit', { id: visit.id, version: 1 }));
  refused(404, await mine(b.token, 'move_visit', { id: visit.id, version: 1, when: visit.when }));
  refused(404, await mine(b.token, 'book_visit', booking(a.person, doctor.id, '11:00')));
  refused(404, await mine(b.token, 'remove_person', { id: a.person }));
  refused(404, await mine(b.token, 'update_person', { id: a.person, version: 1, relation: 'child', details: details('Z') }));
  // A visit of someone else gives no extra free time either.
  const url = `/v1/me/slots?doctorId=${doctor.id}&date=${visit.when.date}`;
  assert.ok(!ok(await read(b.token, `${url}&visitId=${visit.id}`)).sessions[0].times.includes('10:00'));
  assert.ok(ok(await read(a.token, `${url}&visitId=${visit.id}`)).sessions[0].times.includes('10:00'));
});

test('a first visit is a request that holds its time until staff answer', async () => {
  const doctor = await newDoctor();
  const { token, person } = await newLogin();
  const visit = booking(person, doctor.id);
  assert.equal(ok(await mine(token, 'book_visit', visit)).status, 'requested');

  const { visits, people } = ok(await staffRead('/v1/requests'));
  assert.ok(visits.some(({ id }: { id: string }) => id === visit.id));
  assert.ok(people.some(({ patient }: { patient: { id: string } }) => patient.id === person));
  const other = await newRecord('Someone else');
  const { personId: _, ...sameTime } = booking(person, doctor.id);
  refused(409, await staff('book_appointment', { ...sameTime, patientId: other, urgent: false }));

  ok(await staff('set_appointment_status', { id: visit.id, version: 1, status: 'booked' }));
  assert.equal((await visitsOf(token))[0].status, 'booked');
  const { rows } = await clinic.pool.query('SELECT action FROM audit_log WHERE entity_id = $1 ORDER BY seq DESC LIMIT 1', [visit.id]);
  assert.equal(rows[0].action, 'appointment.confirmed');
});

test('a confirmed patient is booked at once, and two people never share a time', async () => {
  const doctor = await newDoctor();
  const logins = [await newLogin(), await newLogin(), await newLogin()];
  for (const { person } of logins) ok(await staff('confirm_access', { patientId: person }));
  const replies = await Promise.all(logins.map(({ token, person }) => mine(token, 'book_visit', booking(person, doctor.id))));
  assert.deepEqual(replies.map(({ status }) => status).sort(), [200, 409, 409]);
  assert.equal(replies.find(({ status }) => status === 200)!.body.result.status, 'booked');
});

test('sending the same booking twice saves it once', async () => {
  const doctor = await newDoctor();
  const { token, person } = await newLogin();
  const visit = booking(person, doctor.id);
  const operationId = uuidv7();
  ok(await mine(token, 'book_visit', visit, operationId));
  ok(await mine(token, 'book_visit', visit, operationId));
  assert.equal((await visitsOf(token)).length, 1);
});

test('a patient has two visits coming at most, and a login two unanswered requests', async () => {
  const doctors = [await newDoctor(), await newDoctor(), await newDoctor()];
  const { token, person } = await newLogin();
  const child = await addPerson(token, 'Kiran');
  ok(await mine(token, 'book_visit', booking(person, doctors[0]!.id)));
  ok(await mine(token, 'book_visit', booking(child, doctors[1]!.id)));
  refused(409, await mine(token, 'book_visit', booking(child, doctors[2]!.id)), /still has to answer/);
  ok(await staff('confirm_access', { patientId: person }));
  ok(await mine(token, 'book_visit', booking(person, doctors[1]!.id, '11:00')));
  refused(409, await mine(token, 'book_visit', booking(person, doctors[2]!.id)), /already has 2 visits/);
});

test('booking stays within 60 days and never in the past', async () => {
  const doctor = await newDoctor();
  const { token, person } = await newLogin();
  refused(400, await mine(token, 'book_visit', booking(person, doctor.id, '10:00', addDays(today, 61))), /60 days/);
  refused(409, await mine(token, 'book_visit', booking(person, doctor.id, '10:00', addDays(today, -1))));
  refused(400, await mine(token, 'book_visit', { ...booking(person, doctor.id), when: { kind: 'now' } }));
});

test('a visit can be moved or cancelled until the clinic’s notice time', async () => {
  const doctor = await newDoctor();
  const { token, person } = await newLogin();
  ok(await staff('confirm_access', { patientId: person }));
  const visit = booking(person, doctor.id);
  ok(await mine(token, 'book_visit', visit));
  const when = { ...visit.when, time: '11:30' };
  refused(409, await mine(token, 'move_visit', { id: visit.id, version: 9, when }));
  assert.equal(ok(await mine(token, 'move_visit', { id: visit.id, version: 1, when })).status, 'booked');

  await clinic.pool.query('UPDATE appointments SET starts_at = now() + interval \'1 hour\', ends_at = now() + interval \'2 hours\' WHERE id = $1', [visit.id]);
  assert.equal((await visitsOf(token))[0].canChange, false);
  refused(409, await mine(token, 'cancel_visit', { id: visit.id, version: 2 }), /call the clinic/);
  await clinic.pool.query('UPDATE appointments SET starts_at = now() + interval \'3 hours\', ends_at = now() + interval \'4 hours\' WHERE id = $1', [visit.id]);
  ok(await mine(token, 'cancel_visit', { id: visit.id, version: 2 }));
  assert.equal((await visitsOf(token))[0].status, 'cancelled');
});

test('moving a visit staff agreed to asks them again, unless they know the patient', async () => {
  const doctor = await newDoctor();
  const { token, person } = await newLogin();
  const visit = booking(person, doctor.id);
  ok(await mine(token, 'book_visit', visit));
  ok(await staff('set_appointment_status', { id: visit.id, version: 1, status: 'booked' }));
  const when = { ...visit.when, time: '11:00' };
  assert.equal(ok(await mine(token, 'move_visit', { id: visit.id, version: 2, when })).status, 'requested');
});

test('requests nobody answers give their time back', async () => {
  const doctor = await newDoctor();
  const { token, person } = await newLogin();
  const visit = booking(person, doctor.id);
  ok(await mine(token, 'book_visit', visit));
  await expireRequests(clinic.pool);
  assert.equal((await visitsOf(token))[0].status, 'requested');
  await clinic.pool.query("UPDATE appointments SET created_at = now() - interval '49 hours' WHERE id = $1", [visit.id]);
  await expireRequests(clinic.pool);
  assert.equal((await visitsOf(token))[0].status, 'cancelled');
  assert.ok(ok(await read(token, `/v1/me/slots?doctorId=${doctor.id}&date=${visit.when.date}`)).sessions[0].times.includes('10:00'));
});

test('joining an app record with the clinic’s own keeps both sides’ details', async () => {
  const doctor = await newDoctor();
  const { token, person, phone } = await newLogin('Sunita Das');
  const record = await newRecord('Sunita Dass', phone, ['Penicillin']);
  const visit = booking(person, doctor.id);
  ok(await mine(token, 'book_visit', visit));

  const before = ok(await staffRead(`/v1/patients/${person}/access`));
  assert.deepEqual([before.access.phone, before.access.confirmed], [phone, null]);
  assert.ok(before.sameAs.some(({ id }: { id: string }) => id === record));

  // The same surname alone does not make two people look alike.
  const relative = await newRecord('Rohan Das');
  const { sameAs } = ok(await staffRead(`/v1/patients/${person}/access`));
  assert.ok(!sameAs.some(({ id }: { id: string }) => id === relative));

  ok(await staff('link_record', { fromId: person, toId: record }));
  const [joined, ...rest] = await peopleOf(token);
  assert.deepEqual([joined.id, joined.fullName, joined.relation, joined.confirmed, rest.length], [record, 'Sunita Dass', 'self', true, 0]);
  assert.equal((await visitsOf(token))[0].person.id, record);
  const { patient } = ok(await staffRead(`/v1/patients/${record}`));
  assert.deepEqual([patient.allergies, patient.birthYear], [['Penicillin'], 1990]);
  assert.equal(ok(await staffRead(`/v1/patients/${person}`)).patient.archived, true);
  refused(409, await staff('confirm_access', { patientId: record }));

  const other = await newLogin('Sunita Das');
  refused(409, await staff('link_record', { fromId: other.person, toId: record }), /already sees/);
});

test('staff can take access away and sign a patient out of every phone', async () => {
  const { token, person } = await newLogin();
  ok(await staff('confirm_access', { patientId: person }));
  assert.equal(ok(await staff('sign_out_patient', { patientId: person })).phones, 1);
  refused(401, await read(token, '/v1/me/people'));
  ok(await staff('remove_access', { patientId: person }));
  assert.equal(ok(await staffRead(`/v1/patients/${person}/access`)).access, null);
  refused(409, await staff('remove_access', { patientId: person }));
});

test('people change their own details only until the clinic confirms them', async () => {
  const { token, person } = await newLogin();
  const input = { id: person, version: 1, relation: 'self', details: details('Meera P') };
  ok(await mine(token, 'update_person', input));
  ok(await staff('confirm_access', { patientId: person }));
  const [{ version }] = await peopleOf(token);
  refused(403, await mine(token, 'update_person', { ...input, version, details: details('Other') }), /ask them/);
  ok(await mine(token, 'update_person', { ...input, version, details: { ...input.details, whatsappOk: false } }));
  assert.equal((await peopleOf(token))[0].whatsappOk, false);
  refused(409, await mine(token, 'add_person', { id: uuidv7(), relation: 'self', details: details('Again') }), /already added yourself/);
});

test('removing a person keeps the record only when the clinic knows them', async () => {
  const doctor = await newDoctor();
  const { token } = await newLogin();
  const stranger = await addPerson(token, 'Never came');
  const known = await addPerson(token, 'Known');
  ok(await staff('confirm_access', { patientId: known }));
  const visit = booking(known, doctor.id);
  ok(await mine(token, 'book_visit', visit));
  refused(409, await mine(token, 'remove_person', { id: known }), /Cancel it first/);
  ok(await mine(token, 'cancel_visit', { id: visit.id, version: 1 }));
  for (const id of [stranger, known]) ok(await mine(token, 'remove_person', { id }));
  assert.equal((await peopleOf(token)).length, 1);
  const isArchived = async (id: string) => ok(await staffRead(`/v1/patients/${id}`)).patient.archived;
  assert.deepEqual([await isArchived(stranger), await isArchived(known)], [true, false]);
});

test('a login has at most eight people', async () => {
  const { token } = await newLogin();
  for (let count = 1; count < 8; count += 1) await addPerson(token, `Child ${count}`);
  refused(409, await mine(token, 'add_person', { id: uuidv7(), relation: 'child', details: details('Ninth') }), /up to 8/);
});

test('doctors’ reasons for time off stay with the staff', async () => {
  const doctor = await newDoctor();
  const day = addDays(today, 3);
  ok(await staff('add_time_off', { id: uuidv7(), doctorId: doctor.id, firstDay: day, lastDay: day, fromTime: null, toTime: null, reason: 'Surgery' }));
  const { token } = await newLogin();
  const reply = await read(token, '/v1/me/doctors');
  assert.ok(!JSON.stringify(reply.body).includes('Surgery'));
  assert.ok(!JSON.stringify(reply.body).includes('T-1'));
  assert.deepEqual(ok(await read(token, `/v1/me/slots?doctorId=${doctor.id}&date=${day}`)).sessions, []);
});

test('the queue counts who is ahead and says nothing about them', async () => {
  const doctor = await newDoctor({ opensAt: '00:00', closesAt: '23:59', bookingMode: 'token', slotMinutes: 10, maxTokens: 50 });
  const take = async (patientId: string) => {
    const id = uuidv7();
    ok(await staff('book_appointment', { id, patientId, doctorId: doctor.id, when: { kind: 'now' }, reason: null, urgent: false }));
    return id;
  };
  const first = await take(await newRecord('First'));
  await take(await newRecord('Second'));
  const { token, person } = await newLogin();
  const visit = await take(person);
  const queue = async () => ok(await read(token, `/v1/me/visits/${visit}/queue`)).queue;

  ok(await staff('set_appointment_status', { id: first, version: 1, status: 'with_doctor' }));
  const waiting = await queue();
  assert.deepEqual([waiting.ahead, waiting.nowSeeing], [2, 1]);
  ok(await staff('set_appointment_status', { id: first, version: 2, status: 'done' }));
  assert.equal((await queue()).ahead, 1);
  ok(await staff('set_appointment_urgent', { id: visit, version: 1, urgent: true }));
  assert.equal((await queue()).ahead, 0);
  ok(await staff('set_appointment_status', { id: visit, version: 2, status: 'with_doctor' }));
  assert.deepEqual(await queue(), { ahead: 0, nowSeeing: 3, expectedAt: null, lateMinutes: 0 });
  ok(await staff('set_appointment_status', { id: visit, version: 3, status: 'done' }));
  assert.equal(await queue(), null);
});

test('a delay reaches those who wait, moves their time, and ends when the doctor is on time', async () => {
  const doctor = await newDoctor({ opensAt: '00:00', closesAt: '23:59', bookingMode: 'token', slotMinutes: 10, maxTokens: 50 });
  const { token, person } = await newLogin();
  const visit = uuidv7();
  ok(await staff('book_appointment', { id: visit, patientId: person, doctorId: doctor.id, when: { kind: 'now' }, reason: null, urgent: false }));
  const queue = async () => ok(await read(token, `/v1/me/visits/${visit}/queue`)).queue;
  const delayOf = async () =>
    ok(await staffRead('/v1/doctors')).doctors.find(({ id }: { id: string }) => id === doctor.id).delay;

  assert.equal((await queue()).lateMinutes, 0);
  ok(await staff('set_delay', { doctorId: doctor.id, minutes: 45 }));
  assert.equal((await queue()).lateMinutes, 45);
  assert.deepEqual(await delayOf(), { minutes: 45, until: '23:59' });
  ok(await staff('set_delay', { doctorId: doctor.id, minutes: 20 }));
  assert.equal((await queue()).lateMinutes, 20);

  // Set for a session that is long over, it says nothing about this visit.
  await clinic.pool.query("UPDATE doctor_delays SET session_ends = '00:00' WHERE doctor_id = $1", [doctor.id]);
  assert.equal((await queue()).lateMinutes, 0);
  ok(await staff('set_delay', { doctorId: doctor.id, minutes: 0 }));
  assert.equal(await delayOf(), null);
  const { rows } = await clinic.pool.query('SELECT action FROM audit_log WHERE entity_id = $1 ORDER BY seq DESC LIMIT 1', [doctor.id]);
  assert.equal(rows[0].action, 'doctor.on_time');
});

test('a doctor without hours today cannot be late, and patients cannot say one is', async () => {
  const id = await clinic.addUser(newPhone(), { isDoctor: true });
  refused(409, await staff('set_delay', { doctorId: id, minutes: 30 }), /no working hours today/);
  refused(400, await staff('set_delay', { doctorId: id, minutes: 500 }));
  const { token } = await newLogin();
  refused(400, await mine(token, 'set_delay', { doctorId: id, minutes: 30 }));
});
