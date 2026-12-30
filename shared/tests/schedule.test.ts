// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { describeWeekdays, type DoctorHours, formatDuration, formatTime, groupHours, hoursOn, minutesBetween } from '../src/index.ts';

const day = (weekday: number, opensAt = '10:00', closesAt = '13:00'): DoctorHours => ({
  id: `${weekday}-${opensAt}`,
  version: 1,
  weekday,
  opensAt,
  closesAt,
  bookingMode: 'time',
  slotMinutes: 15,
  maxTokens: null,
});

test('days with the same hours are shown together', () => {
  const groups = groupHours([day(0, '11:00'), day(2), day(1, '17:00', '20:00'), day(1)]);
  assert.deepEqual(
    groups.map((group) => [group.opensAt, group.days.map(({ weekday }) => weekday)]),
    [['10:00', [1, 2]], ['17:00', [1]], ['11:00', [0]]],
  );
});

test('weekdays read the way people say them', () => {
  assert.equal(describeWeekdays([6, 1, 2, 3, 4, 5]), 'Mon to Sat');
  assert.equal(describeWeekdays([1, 2, 3, 5]), 'Mon to Wed, Fri');
  assert.equal(describeWeekdays([0, 6]), 'Sat, Sun');
  assert.equal(describeWeekdays([0, 1, 2, 3, 4, 5, 6]), 'Every day');
});

test('times are shown on a 12-hour clock', () => {
  assert.deepEqual(['00:00', '09:05', '12:00', '17:30'].map(formatTime), ['12 AM', '9:05 AM', '12 PM', '5:30 PM']);
  assert.equal(minutesBetween('09:45', '13:00'), 195);
});

test('time off removes the hours it covers completely', () => {
  const off = { id: 'x', firstDay: '2027-01-04', lastDay: '2027-01-05', fromTime: null, toTime: null, reason: null };
  const hours = [day(1, '17:00', '20:00'), day(1), day(3)];
  assert.deepEqual(hoursOn({ hours, timeOff: [] }, '2027-01-04').map((h) => h.opensAt), ['10:00', '17:00']);
  assert.deepEqual(hoursOn({ hours, timeOff: [off] }, '2027-01-04'), []);
  assert.equal(hoursOn({ hours, timeOff: [{ ...off, fromTime: '10:00', toTime: '11:00' }] }, '2027-01-04').length, 2);
  const morning = { ...off, lastDay: '2027-01-04', fromTime: '09:00', toTime: '13:00' };
  assert.deepEqual(hoursOn({ hours, timeOff: [morning] }, '2027-01-04').map((h) => h.opensAt), ['17:00']);
  assert.equal(hoursOn({ hours, timeOff: [off] }, '2027-01-06').length, 1);
});

test('durations read the way people say them', () => {
  assert.deepEqual([15, 60, 90, 120].map(formatDuration), ['15 minutes', '1 hour', '1 hour 30 minutes', '2 hours']);
});
