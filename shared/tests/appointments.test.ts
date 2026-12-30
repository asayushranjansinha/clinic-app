// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { compareInQueue, type DoctorHours, freeTimes, nextStatuses } from '../src/index.ts';

const session: DoctorHours = {
  id: 's',
  version: 1,
  weekday: 1,
  opensAt: '10:00',
  closesAt: '12:10',
  bookingMode: 'time',
  slotMinutes: 30,
  maxTokens: null,
};
const day = { date: '2027-01-04', timeOff: [], taken: [], notBefore: null };

test('free times fill the session without running past its end', () => {
  assert.deepEqual(freeTimes(session, day), ['10:00', '10:30', '11:00', '11:30']);
});

test('taken times, time off and the past are not offered', () => {
  // A visit of another length still blocks every time it touches.
  assert.deepEqual(freeTimes(session, { ...day, taken: [{ from: '10:15', to: '10:45' }] }), ['11:00', '11:30']);
  const off = { id: 'o', firstDay: day.date, lastDay: day.date, fromTime: '11:00', toTime: '11:30', reason: null };
  assert.deepEqual(freeTimes(session, { ...day, timeOff: [off] }), ['10:00', '10:30', '11:30']);
  assert.deepEqual(freeTimes(session, { ...day, timeOff: [{ ...off, fromTime: null, toTime: null }] }), []);
  assert.deepEqual(freeTimes(session, { ...day, notBefore: '10:31' }), ['11:00', '11:30']);
});

test('a visit moves only to a status that makes sense', () => {
  const visit = { status: 'booked', date: '2027-01-04', walkIn: false } as const;
  assert.deepEqual(nextStatuses(visit, '2027-01-04'), ['arrived', 'no_show', 'cancelled']);
  assert.deepEqual(nextStatuses(visit, '2027-01-03'), ['cancelled']);
  assert.ok(!nextStatuses({ ...visit, status: 'arrived', walkIn: true }, '2027-01-04').includes('booked'));
  assert.deepEqual(nextStatuses({ ...visit, status: 'cancelled' }, '2027-01-04'), []);
});

test('emergencies go first, then the order of times and tokens', () => {
  const visit = (id: string, startsAt: string, tokenNo: number | null, urgent = false) => ({
    id,
    date: day.date,
    startsAt,
    tokenNo,
    urgent,
  });
  const queue = [visit('c', '10:00', 12), visit('b', '10:00', 2), visit('d', '18:00', 1), visit('a', '18:00', 9, true)];
  assert.deepEqual(queue.sort(compareInQueue).map(({ id }) => id), ['a', 'b', 'c', 'd']);
});
