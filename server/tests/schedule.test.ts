// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { uuidv7 } from '@clinic/shared';
import { createClinic, type TestClinic } from './clinic.ts';

let clinic: TestClinic;
let reception: string;
let doctorToken: string;
let phones = 0;

before(async () => {
  clinic = await createClinic();
  await clinic.addUser('+919866000001', { isReception: true });
  await clinic.addUser('+919866000002', { isDoctor: true });
  reception = (await clinic.signIn('+919866000001')).accessToken;
  doctorToken = (await clinic.signIn('+919866000002')).accessToken;
});
after(() => clinic.close());

const newDoctor = () => clinic.addUser(`+9198660001${String((phones += 1)).padStart(2, '0')}`, { isDoctor: true });
const run = (type: string, input: object, token = reception) =>
  clinic.call('POST', '/v1/operations', { token, body: { id: uuidv7(), type, input } });
const hours = (doctorId: string, changes: object = {}) => ({
  doctorId,
  replaces: [],
  weekdays: [1, 2],
  opensAt: '10:00',
  closesAt: '13:00',
  bookingMode: 'time',
  slotMinutes: 15,
  maxTokens: null,
  ...changes,
});
const read = async (doctorId: string) => {
  const { body } = await clinic.call('GET', '/v1/doctors', { token: reception });
  return body.doctors.find((doctor: { id: string }) => doctor.id === doctorId);
};
const seen = (list: { id: string; version: number }[]) => list.map(({ id, version }) => ({ id, version }));

test('hours are saved for several days, by reception or a doctor', async () => {
  const id = await newDoctor();
  assert.equal((await run('save_hours', hours(id))).status, 200);
  const evening = hours(id, { weekdays: [1], opensAt: '17:00', closesAt: '20:00', bookingMode: 'token', maxTokens: 30 });
  assert.equal((await run('save_hours', evening, doctorToken)).status, 200);
  assert.deepEqual(
    (await read(id)).hours.map((h: any) => [h.weekday, h.opensAt, h.closesAt, h.bookingMode, h.maxTokens]),
    [
      [1, '10:00', '13:00', 'time', null],
      [1, '17:00', '20:00', 'token', 30],
      [2, '10:00', '13:00', 'time', null],
    ],
  );
});

test('a doctor cannot have two sessions at once, but can have one right after another', async () => {
  const id = await newDoctor();
  await run('save_hours', hours(id));
  const overlap = await run('save_hours', hours(id, { weekdays: [2, 3], opensAt: '12:00', closesAt: '15:00' }));
  assert.equal(overlap.status, 409);
  assert.equal((await read(id)).hours.length, 2, 'nothing was saved for Wednesday either');
  assert.equal((await run('save_hours', hours(id, { opensAt: '13:00', closesAt: '15:00' }))).status, 200);
});

test('changing hours keeps the days that stay and drops the others', async () => {
  const id = await newDoctor();
  await run('save_hours', hours(id));
  const first = (await read(id)).hours;
  const change = hours(id, { replaces: seen(first), weekdays: [2, 3], opensAt: '11:00' });
  assert.equal((await run('save_hours', change)).status, 200);
  const second = (await read(id)).hours;
  assert.deepEqual(second.map((h: any) => [h.weekday, h.opensAt]), [[2, '11:00'], [3, '11:00']]);
  assert.equal(second[0].id, first[1].id);
  assert.equal((await run('save_hours', change)).status, 409, 'an old copy is refused');
});

test('removed hours can be added again', async () => {
  const id = await newDoctor();
  await run('save_hours', hours(id));
  assert.equal((await run('remove_hours', { doctorId: id, hours: seen((await read(id)).hours) })).status, 200);
  assert.deepEqual((await read(id)).hours, []);
  assert.equal((await run('save_hours', hours(id))).status, 200);
});

test('impossible hours are refused', async () => {
  const id = await newDoctor();
  for (const wrong of [
    { weekdays: [] },
    { weekdays: [1, 1] },
    { closesAt: '10:00' },
    { opensAt: '25:00' },
    { closesAt: '10:10' },
    { bookingMode: 'token' },
    { maxTokens: 20 },
  ]) {
    assert.equal((await run('save_hours', hours(id, wrong))).status, 400, JSON.stringify(wrong));
  }
  assert.equal((await run('save_hours', hours(uuidv7()))).status, 404);
});

test('time off keeps its days in the clinic’s timezone', async () => {
  const id = await newDoctor();
  const off = { doctorId: id, firstDay: '2090-01-05', lastDay: '2090-01-08', fromTime: null, toTime: null, reason: null };
  const trip = { ...off, id: uuidv7(), reason: 'Conference' };
  const morning = { ...off, id: uuidv7(), firstDay: '2090-02-01', lastDay: '2090-02-01', fromTime: '09:00', toTime: '11:30' };
  assert.equal((await run('add_time_off', trip)).status, 200);
  assert.equal((await run('add_time_off', morning)).status, 200);
  const strip = ({ doctorId, ...rest }: typeof trip | typeof morning) => rest;
  assert.deepEqual((await read(id)).timeOff, [strip(trip), strip(morning)]);

  const { rows } = await clinic.pool.query('SELECT starts_at, ends_at FROM time_off WHERE id = $1', [trip.id]);
  assert.equal(rows[0].starts_at.toISOString(), '2090-01-04T18:30:00.000Z');
  assert.equal(rows[0].ends_at.toISOString(), '2090-01-08T18:30:00.000Z');

  assert.equal((await run('remove_time_off', { id: trip.id })).status, 200);
  assert.equal((await run('remove_time_off', { id: trip.id })).status, 404);
  assert.equal((await read(id)).timeOff.length, 1);
});

test('time off must make sense and not be over', async () => {
  const id = await newDoctor();
  const off = { doctorId: id, firstDay: '2090-01-05', lastDay: '2090-01-05', fromTime: null, toTime: null, reason: null };
  for (const wrong of [
    { lastDay: '2090-01-04' },
    { fromTime: '09:00' },
    { fromTime: '11:00', toTime: '09:00' },
    { lastDay: '2090-01-06', fromTime: '09:00', toTime: '11:00' },
    { firstDay: '2020-01-05', lastDay: '2020-01-05' },
    { firstDay: '2090-02-30', lastDay: '2090-03-01' },
  ]) {
    assert.equal((await run('add_time_off', { ...off, id: uuidv7(), ...wrong })).status, 400, JSON.stringify(wrong));
  }
});
