// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { nextVisitDue, recentAdvice } from '../src/my/reminders.ts';
import type { MyRecord, MyTreatment, MyVisit, PastVisit } from '../src/my/types.ts';

const today = '2027-01-20';
const visit = (id: string, date: string, changes: Partial<PastVisit> = {}): PastVisit => ({
  id,
  date,
  doctor: { id: 'rao', name: 'Dr. Rao' },
  returnBy: null,
  patientSummary: null,
  readings: [],
  work: [],
  ...changes,
});
const course = (changes: Partial<MyTreatment> = {}) =>
  ({ id: 't', title: 'Root canal', status: 'active', sessionsDone: 1, sessionsPlanned: 3, gapDays: 7, startedOn: '2027-01-01', doctor: { id: 'sen', name: 'Dr. Sen' }, ...changes }) as MyTreatment;
const record = (visits: PastVisit[], treatments: MyTreatment[] = []): MyRecord => ({
  today,
  visits,
  treatments,
  prescriptions: [],
  allergies: [],
});
const worked = [{ treatmentId: 't', title: 'Root canal', sessionNo: 1 }];

test('the next visit of a treatment counts from the last one, or from its start', () => {
  assert.deepEqual(nextVisitDue(record([visit('a', '2027-01-15', { work: worked })], [course()]), []), {
    by: '2027-01-22',
    title: 'Root canal',
    doctorId: 'sen',
  });
  assert.equal(nextVisitDue(record([], [course({ sessionsDone: 0 })]), [])!.by, '2027-01-08');
});

test('nothing is asked too early, for a finished course, or while a visit is booked', () => {
  const soon = record([visit('a', '2027-01-19', { work: worked })], [course({ gapDays: 30 })]);
  assert.equal(nextVisitDue(soon, []), null);
  assert.equal(nextVisitDue(record([], [course({ sessionsDone: 3 })]), []), null);
  assert.equal(nextVisitDue(record([], [course({ status: 'proposed' })]), []), null);
  assert.equal(nextVisitDue(record([], [course()]), [{} as MyVisit]), null);
});

test('a check-up is forgotten once the same doctor has seen the person again', () => {
  const asked = visit('old', '2027-01-05', { returnBy: '2027-01-12' });
  assert.deepEqual(nextVisitDue(record([asked]), []), { by: '2027-01-12', title: null, doctorId: 'rao' });
  assert.equal(nextVisitDue(record([visit('new', '2027-01-11'), asked]), []), null);
  const other = visit('new', '2027-01-11', { doctor: { id: 'sen', name: 'Dr. Sen' } });
  assert.equal(nextVisitDue(record([other, asked]), [])!.by, '2027-01-12');
});

test('advice stays for a week, and only when the doctor shared some', () => {
  const visits = [
    visit('fresh', '2027-01-14', { patientSummary: 'Rest' }),
    visit('silent', '2027-01-19'),
    visit('old', '2027-01-13', { patientSummary: 'Rest' }),
  ];
  assert.deepEqual(recentAdvice(record(visits)).map(({ id }) => id), ['fresh']);
});
