// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Account, Appointment, Bill, Doctor, Patient, PatientRecord, Treatment } from '../src/api/types.ts';
import type { Change, OfflineInputs, OfflineType } from '../src/offline/changes.ts';
import {
  type Known,
  matchesSearch,
  showAccount,
  showAppointment,
  showAppointments,
  showPatient,
  showRecord,
  showSearch,
  showSlots,
} from '../src/offline/show-waiting.ts';

const MADE_AT = new Date(2026, 11, 31, 10, 20).getTime();
const TODAY = '2026-12-31';

let ids = 0;
const change = <Type extends OfflineType>(type: Type, input: OfflineInputs[Type]) =>
  ({ id: `change-${(ids += 1)}`, type, input, about: 'Asha', madeAt: MADE_AT, problem: null }) as Change;

const details = { fullName: 'Asha Rao', phone: '+919812345678', birthYear: 1990, gender: null, allergies: [], whatsappOk: false };
const asha: Patient = { id: 'asha', ...details, archived: false, version: 3 };
const doctor = {
  id: 'doctor',
  name: 'Dr. Sen',
  specialty: 'general',
  timeOff: [],
  hours: [
    { id: 'tokens', version: 1, weekday: 4, opensAt: '10:00', closesAt: '13:00', bookingMode: 'token', slotMinutes: 10, maxTokens: 20 },
  ],
} as Doctor;
const known: Known = {
  me: { id: 'doctor', name: 'Dr. Sen' },
  fields: [],
  patient: (id) => (id === 'asha' ? asha : null),
  doctor: (id) => (id === 'doctor' ? doctor : null),
};
const visit: Appointment = {
  id: 'visit',
  version: 1,
  status: 'booked',
  date: TODAY,
  startsAt: '10:30',
  endsAt: '10:40',
  tokenNo: null,
  walkIn: false,
  urgent: false,
  reason: null,
  arrivedAt: null,
  doctor: { id: 'doctor', name: 'Dr. Sen' },
  patient: asha,
};
const notes = (changes: Partial<OfflineInputs['save_visit']> = {}) =>
  change('save_visit', {
    id: 'notes',
    version: 0,
    patientId: 'asha',
    appointmentId: 'visit',
    answers: {},
    readings: [],
    notes: null,
    patientSummary: null,
    returnBy: null,
    work: [],
    finish: true,
    ...changes,
  });
const booking = (when: OfflineInputs['book_appointment']['when']) =>
  change('book_appointment', { id: 'new', patientId: 'asha', doctorId: 'doctor', when, reason: null, urgent: false });

test('a patient registered and then corrected without internet shows the correction', () => {
  const changes = [
    change('add_patient', { id: 'new', details }),
    change('update_patient', { id: 'new', version: 1, archived: false, details: { ...details, fullName: 'Asha Roy' } }),
  ];
  const patient = showPatient(null, 'new', changes)!;
  assert.deepEqual([patient.fullName, patient.version], ['Asha Roy', 2]);
});

test('an edit made from an older version is not shown, because the server will refuse it', () => {
  const edit = change('update_patient', { id: 'asha', version: 2, archived: true, details });
  assert.equal(showPatient(asha, 'asha', [edit]), asha);
});

test('a search finds people by part of a name or number, and people registered on this phone', () => {
  assert.ok(matchesSearch(asha, 'rao'));
  assert.ok(matchesSearch(asha, '98123'));
  assert.ok(matchesSearch(asha, '098123 45678'));
  assert.ok(!matchesSearch(asha, '77777'));
  assert.ok(!matchesSearch({ ...asha, phone: null }, '98123'));
  const added = change('add_patient', { id: 'new', details: { ...details, fullName: 'Bela' } });
  assert.deepEqual(showSearch([asha], 'bel', [added]).map(({ id }) => id), ['new', 'asha']);
  assert.deepEqual(showSearch([asha], 'rao', [added]).map(({ id }) => id), ['asha']);
});

test('steps taken one after another each build on the last', () => {
  const step = (version: number, status: Appointment['status']) =>
    change('set_appointment_status', { id: 'visit', version, status });
  const after = showAppointment(visit, 'visit', [step(1, 'arrived'), step(2, 'with_doctor')], known)!;
  assert.deepEqual([after.status, after.version, after.arrivedAt], ['with_doctor', 3, '10:20']);
});

test('a change the server has already saved is not applied twice', () => {
  const arrived = change('set_appointment_status', { id: 'visit', version: 1, status: 'arrived' });
  const once = showAppointment(visit, 'visit', [arrived], known)!;
  assert.deepEqual(showAppointment(once, 'visit', [arrived], known), once);
});

test('a booking shows as not confirmed, on its own day only', () => {
  const booked = booking({ kind: 'token', date: '2027-01-07', hoursId: 'tokens' });
  const on = (date: string) => showAppointments([visit], (one) => one.date === date, [booked], known);
  assert.deepEqual(on('2027-01-07').map(({ id }) => id), ['new', 'visit']);
  assert.deepEqual(on(TODAY).map(({ id }) => id), ['visit']);
  const [shown] = on('2027-01-07');
  assert.deepEqual([shown!.unconfirmed, shown!.startsAt, shown!.tokenNo], ['token', '10:00', null]);
});

test('someone added at the desk is waiting at once', () => {
  const shown = showAppointment(null, 'new', [booking({ kind: 'now' })], known)!;
  assert.deepEqual([shown.status, shown.date, shown.arrivedAt, shown.endsAt], ['arrived', TODAY, '10:20', '10:30']);
});

test('finishing the notes ends the visit, and saving them for now brings the patient in', () => {
  assert.equal(showAppointment(visit, 'visit', [notes()], known)!.status, 'done');
  assert.equal(showAppointment(visit, 'visit', [notes({ finish: false })], known)!.status, 'with_doctor');
});

test('notes count as one session however often they are corrected', () => {
  const treatment = { id: 'knee', title: 'Knee therapy', sessionsDone: 3 } as Treatment;
  const record: PatientRecord = { today: TODAY, visits: [], treatments: [treatment], conditions: [] };
  const work = [{ treatmentId: 'knee', workDone: 'Stretching' }];
  const changes = [notes({ work }), notes({ work, version: 1, notes: 'Better' })];
  const after = showRecord(record, 'asha', changes, known);
  assert.equal(after.treatments[0]!.sessionsDone, 4);
  assert.equal(after.visits.length, 1);
  const [saved] = after.visits;
  assert.deepEqual([saved!.version, saved!.notes, saved!.work[0]!.sessionNo], [2, 'Better', 4]);
  assert.deepEqual(showRecord(after, 'asha', changes, known), after);
});

test('a payment pays the chosen bill, then the oldest, and the rest is an advance', () => {
  const bill = (id: string, total: number, paid = 0) => ({ id, number: id, total, paid, cancelled: false }) as Bill;
  const account: Account = {
    today: TODAY,
    due: 900,
    advance: 0,
    bills: [bill('latest', 300), bill('middle', 200), bill('oldest', 500, 100)],
    receipts: [],
    unbilled: [],
  };
  const pay = (amount: number) =>
    change('take_payment', { id: 'receipt', patientId: 'asha', amount, mode: 'cash', billId: 'latest' });
  const part = showAccount(account, 'asha', [pay(500)], known);
  assert.deepEqual(part.bills.map(({ paid }) => paid), [300, 0, 300]);
  assert.deepEqual([part.due, part.advance, part.receipts[0]!.bills], [400, 0, ['latest', 'oldest']]);
  assert.deepEqual(showAccount(part, 'asha', [pay(500)], known), part);
  const all = showAccount(account, 'asha', [pay(1000)], known);
  assert.deepEqual([all.due, all.advance], [0, 100]);
});

test('times that passed or were given out on this phone are not offered', () => {
  const session = { hoursId: 'morning', opensAt: '10:00', closesAt: '12:00', bookingMode: 'time' as const, tokensLeft: 0 };
  const sessions = [{ ...session, times: ['10:00', '10:30', '11:00', '11:30'] }];
  const booked = booking({ kind: 'time', date: TODAY, time: '11:00' });
  const at = (time: string) => showSlots(sessions, { doctorId: 'doctor', date: TODAY }, [booked], { today: TODAY, time });
  assert.deepEqual(at('10:05')[0]!.times, ['10:30', '11:30']);
  assert.deepEqual(at('12:00'), []);
});

test('a prescription written without internet shows with its visit, and a correction takes its place', () => {
  const medicine = { name: 'Paracetamol', dose: '1 tablet', times: ['night' as const], food: 'after' as const, days: 3, note: null };
  const base = { patientId: 'asha', visitId: 'notes', items: [medicine], advice: null };
  const first = change('issue_prescription', { ...base, id: 'first', replacesId: null });
  const second = change('issue_prescription', { ...base, id: 'second', replacesId: 'first' });
  const late = change('issue_prescription', { ...base, id: 'late', replacesId: 'first' });
  const empty: PatientRecord = { today: TODAY, visits: [], treatments: [], conditions: [], prescriptions: [] };
  const shown = showRecord(empty, 'asha', [first, second, late], known);
  assert.deepEqual(shown.prescriptions.map(({ id, doctor: { name } }) => [id, name]), [['second', 'Dr. Sen']]);
});
