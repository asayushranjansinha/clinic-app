// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

/**
 * Shows changes that still wait for internet on top of what the server last said, so
 * people see their own work at once. Each rule mirrors what the server will do.
 *
 * Every rule is safe to apply to data that has the change already: additions check the
 * id, and edits apply only to the version they were made from.
 */
import { addMinutes, type FormField, isOpen, type Prescription } from '@clinic/shared';
import type { Account, Appointment, Bill, Doctor, OpenSession, Patient, PatientRecord, Visit } from '@/api/types';
import type { Change, OfflineInputs } from './changes';
import { phoneClock } from './phone-clock.ts';

/** What the rules need to know beyond the changes themselves. */
export interface Known {
  me: { id: string; name: string };
  /** The questions of the signed-in doctor's specialty. */
  fields: FormField[];
  patient(id: string): Patient | null;
  doctor(id: string): Doctor | null;
}

export function showPatient(saved: Patient | null, id: string, changes: readonly Change[]): Patient | null {
  let patient = saved;
  for (const { type, input } of changes) {
    if (type === 'add_patient' && input.id === id) patient ??= { id, ...input.details, archived: false, version: 1 };
    if (type === 'update_patient' && input.id === id && patient?.version === input.version) {
      patient = { ...patient, ...input.details, archived: input.archived, version: input.version + 1 };
    }
  }
  return patient;
}

/** Matches as the search does, without its tolerance for misspelling. */
export function matchesSearch({ fullName, phone }: Patient, text: string): boolean {
  const digits = text.replace(/\D/g, '');
  const isNumber = digits.length >= 3 && /^[+\d\s-]+$/.test(text);
  if (isNumber) return phone?.includes(digits.length > 10 ? digits.slice(-10) : digits) ?? false;
  return fullName.toLowerCase().includes(text.toLowerCase());
}

/** Patients found by a search, with those registered or changed on this phone. */
export function showSearch(found: readonly Patient[], text: string, changes: readonly Change[]): Patient[] {
  const added = changes.flatMap(({ type, input }) =>
    type === 'add_patient' && !found.some(({ id }) => id === input.id) ? [showPatient(null, input.id, changes)!] : [],
  );
  return [
    ...added.reverse().filter((patient) => matchesSearch(patient, text)),
    ...found.map((patient) => showPatient(patient, patient.id, changes)!),
  ];
}

export function showAppointment(
  saved: Appointment | null,
  id: string,
  changes: readonly Change[],
  known: Known,
): Appointment | null {
  let visit = saved;
  for (const change of changes) {
    const { type, input } = change;
    if (type === 'book_appointment' && input.id === id) visit ??= book(change, input, known);
    if (!visit) continue;
    if (type === 'set_appointment_status' && input.id === id && visit.version === input.version) {
      visit = setStatus(visit, input.status, change.madeAt);
    }
    if (type === 'set_appointment_urgent' && input.id === id && visit.version === input.version) {
      visit = { ...visit, urgent: input.urgent, version: visit.version + 1 };
    }
    // Writing notes brings the patient in, and finishing them ends the visit.
    if (type === 'save_visit' && input.appointmentId === id) {
      const wasWaiting = visit.status === 'booked' || visit.status === 'arrived';
      if (input.finish && visit.status !== 'done') visit = setStatus(visit, 'done', change.madeAt);
      else if (!input.finish && wasWaiting) visit = setStatus(visit, 'with_doctor', change.madeAt);
    }
  }
  const patient = visit && showPatient(known.patient(visit.patient.id), visit.patient.id, changes);
  return visit && patient ? { ...visit, patient } : visit;
}

/** A list of visits, with the ones booked on this phone that `belongs` lets in. */
export function showAppointments(
  saved: readonly Appointment[],
  belongs: (visit: Appointment) => boolean,
  changes: readonly Change[],
  known: Known,
): Appointment[] {
  const booked = changes.flatMap(({ type, input }) => {
    if (type !== 'book_appointment' || saved.some(({ id }) => id === input.id)) return [];
    const visit = showAppointment(null, input.id, changes, known);
    return visit && belongs(visit) ? [visit] : [];
  });
  return [...booked, ...saved.map((visit) => showAppointment(visit, visit.id, changes, known)!)];
}

function setStatus(visit: Appointment, status: Appointment['status'], at: number): Appointment {
  const notHere = status === 'requested' || status === 'booked' || status === 'no_show';
  const arrivedAt = notHere ? null : status === 'cancelled' ? visit.arrivedAt : (visit.arrivedAt ?? phoneClock(at).time);
  return { ...visit, status, arrivedAt, version: visit.version + 1 };
}

const WALK_IN_MINUTES = 15;

/** A visit nobody has confirmed yet. Its token number comes from the server. */
function book({ madeAt }: Change, input: OfflineInputs['book_appointment'], known: Known): Appointment | null {
  const doctor = known.doctor(input.doctorId);
  // Only the id is certain: the patient may have been registered on this phone too.
  const patient = known.patient(input.patientId);
  if (!doctor || !patient) return null;
  const { when } = input;
  const clock = phoneClock(madeAt);
  const session = when.kind === 'token' ? doctor.hours.find(({ id }) => id === when.hoursId) : undefined;
  const date = when.kind === 'now' ? clock.today : when.date;
  const startsAt = when.kind === 'time' ? when.time : (session?.opensAt ?? clock.time);
  const walkIn = when.kind === 'now';
  return {
    id: input.id,
    version: 1,
    status: walkIn ? 'arrived' : 'booked',
    date,
    startsAt,
    endsAt: session?.closesAt ?? addMinutes(startsAt, doctor.hours[0]?.slotMinutes ?? WALK_IN_MINUTES),
    tokenNo: null,
    walkIn,
    urgent: input.urgent,
    reason: input.reason,
    arrivedAt: walkIn ? clock.time : null,
    doctor: { id: doctor.id, name: doctor.name },
    patient,
    unconfirmed: when.kind,
  };
}

/** Free times, without those already past or given out on this phone. */
export function showSlots(
  sessions: readonly OpenSession[],
  { doctorId, date }: { doctorId: string; date: string },
  changes: readonly Change[],
  now: { today: string; time: string },
): OpenSession[] {
  const given = changes.flatMap(({ type, input }) =>
    type === 'book_appointment' && input.doctorId === doctorId ? [input.when] : [],
  );
  const isPast = (time: string) => date < now.today || (date === now.today && time <= now.time);
  return sessions
    .filter(({ closesAt }) => !isPast(closesAt))
    .map((session) => ({
      ...session,
      times: session.times.filter(
        (time) => !isPast(time) && !given.some((when) => when.kind === 'time' && when.date === date && when.time === time),
      ),
      tokensLeft: Math.max(
        0,
        session.tokensLeft -
          given.filter((when) => when.kind === 'token' && when.date === date && when.hoursId === session.hoursId).length,
      ),
    }));
}

export function showRecord(
  saved: PatientRecord,
  patientId: string,
  changes: readonly Change[],
  known: Known,
): PatientRecord {
  return changes.reduce((record, { type, input, madeAt }) => {
    if (type === 'save_visit' && input.patientId === patientId) return writeVisit(record, input, madeAt, known);
    if (type === 'issue_prescription' && input.patientId === patientId) return prescribe(record, input, madeAt, known);
    return record;
  }, saved);
}

function prescribe(
  record: PatientRecord,
  { id, visitId, items, advice, replacesId }: OfflineInputs['issue_prescription'],
  madeAt: number,
  { me, doctor }: Known,
): PatientRecord {
  const before = record.prescriptions.find((one) => one.visitId === visitId);
  if ((before?.id ?? null) !== replacesId) return record;
  const { specialty = null, registrationNo = null } = doctor(me.id) ?? {};
  const issued: Prescription = {
    id,
    visitId,
    doctor: { ...me, specialty, registrationNo },
    issuedOn: phoneClock(madeAt).today,
    items,
    advice,
  };
  return { ...record, prescriptions: [issued, ...record.prescriptions.filter((one) => one !== before)] };
}

function writeVisit(
  record: PatientRecord,
  input: OfflineInputs['save_visit'],
  madeAt: number,
  known: Known,
): PatientRecord {
  const before = record.visits.find(({ id }) => id === input.id);
  if ((before?.version ?? 0) !== input.version) return record;

  const finished = input.finish || (before?.finished ?? false);
  const visit: Visit = {
    id: input.id,
    version: input.version + 1,
    patientId: input.patientId,
    appointmentId: input.appointmentId,
    doctor: before?.doctor ?? known.me,
    date: before?.date ?? phoneClock(madeAt).today,
    finished,
    fields: before?.fields ?? known.fields,
    answers: input.answers,
    readings: input.readings,
    notes: input.notes,
    patientSummary: input.patientSummary,
    returnBy: input.returnBy,
    shared: before?.shared ?? false,
    work: input.work.map(({ treatmentId, workDone }) => {
      const treatment = record.treatments.find(({ id }) => id === treatmentId);
      const earlier = before?.work.find((one) => one.treatmentId === treatmentId);
      const sessionNo = earlier?.sessionNo ?? (treatment?.sessionsDone ?? 0) + 1;
      return { treatmentId, title: treatment?.title ?? '', sessionNo, workDone };
    }),
  };
  /** Whether a visit counts as a finished session of a treatment. */
  const counts = (one: Visit | undefined, treatmentId: string) =>
    Number(Boolean(one?.finished && one.work.some((work) => work.treatmentId === treatmentId)));
  return {
    ...record,
    visits: before ? record.visits.map((one) => (one.id === visit.id ? visit : one)) : [visit, ...record.visits],
    treatments: record.treatments.map((one) => ({
      ...one,
      sessionsDone: one.sessionsDone + counts(visit, one.id) - counts(before, one.id),
    })),
  };
}

export function showAccount(saved: Account, patientId: string, changes: readonly Change[], known: Known): Account {
  return changes.reduce(
    (account, change) =>
      change.type === 'take_payment' && change.input.patientId === patientId
        ? addPayment(account, change.input, change.madeAt, known)
        : account,
    saved,
  );
}

/** Pays the chosen bill first, then the oldest ones. What is left becomes an advance. */
function addPayment(
  account: Account,
  { id, amount, mode, billId }: OfflineInputs['take_payment'],
  madeAt: number,
  { me }: Known,
): Account {
  if (account.receipts.some((receipt) => receipt.id === id)) return account;
  const oldestFirst = [...account.bills].reverse();
  const inOrder = [...oldestFirst.filter((bill) => bill.id === billId), ...oldestFirst.filter((bill) => bill.id !== billId)];
  const paid = new Map<string, number>();
  let left = amount;
  for (const bill of inOrder) {
    const part = bill.cancelled ? 0 : Math.min(left, bill.total - bill.paid);
    if (part > 0) paid.set(bill.id, part);
    left -= Math.max(0, part);
  }
  const pay = (bill: Bill): Bill => ({ ...bill, paid: bill.paid + (paid.get(bill.id) ?? 0) });
  return {
    ...account,
    due: account.due - (amount - left),
    advance: account.advance + left,
    bills: account.bills.map(pay),
    receipts: [
      {
        id,
        kind: 'payment',
        amount,
        mode,
        at: new Date(madeAt).toISOString(),
        byName: me.name,
        bills: inOrder.filter((bill) => paid.has(bill.id)).map(({ number }) => number),
        note: null,
        cancelReason: null,
      },
      ...account.receipts,
    ],
  };
}

/** Patients whose pages are worth keeping ready: those who may still be seen. */
export const stillToSee = (visits: readonly Appointment[]): string[] => [
  ...new Set(visits.filter(({ status }) => isOpen(status)).map(({ patient }) => patient.id)),
];
