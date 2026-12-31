// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import type { AppointmentStatus } from '@clinic/shared';
import { ApiError, checkConnection, fetchFile, isOffline, OFFLINE_MESSAGE, request, type RequestOptions } from '@/api/client';
import type {
  Account,
  Appointment,
  Clinic,
  Doctor,
  LatestPrescription,
  OpenSession,
  Patient,
  PatientRecord,
  Setup,
} from '@/api/types';
import { toBase64 } from '@/files/base64';
import { sessionStore } from '@/session/session-store';
import type { OfflineInputs, OfflineType } from './changes';
import { connection } from './connection';
import { outbox } from './outbox';
import { phoneClock } from './phone-clock';
import { saved } from './saved';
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
} from './show-waiting';

/** Set on a reply put together on the phone, when the server may know more. */
interface MaybeIncomplete {
  incomplete?: true;
}

const patientKey = (id: string) => `patient:${id}`;
const appointmentKey = (id: string) => `appointment:${id}`;
const dayPath = (date: string) => `/v1/appointments?date=${date}`;

/** Asks the server. While it cannot be reached this fails at once, and a check runs in the background. */
async function ask<T>(path: string, options?: Omit<RequestOptions, 'accessToken'>): Promise<T> {
  if (connection.isOnline()) return sessionStore.call<T>(path, options);
  void checkConnection();
  throw new ApiError('offline', OFFLINE_MESSAGE);
}

/** Asks the server, or falls back on what the phone knows. Without either, the failure stands. */
async function readOr<T>(live: () => Promise<T>, fallback: () => T | null): Promise<T> {
  try {
    return await live();
  } catch (error) {
    const known = isOffline(error) ? fallback() : null;
    if (known === null) throw error;
    return known;
  }
}

/** A reply that is shown as it was saved. */
export const read = <T>(path: string): Promise<T> =>
  readOr(
    async () => {
      const reply = await ask<T>(path);
      saved.put(path, reply);
      return reply;
    },
    () => saved.get<T>(path),
  );

/** Open to everyone, so it is asked for without signing in. */
export const readClinic = (): Promise<Clinic> =>
  readOr(
    async () => {
      const clinic = await request<Clinic>('/v1/clinic');
      saved.put('/v1/clinic', clinic);
      return clinic;
    },
    () => saved.get<Clinic>('/v1/clinic'),
  );

/** A logo never changes under the same id, so a saved copy is as good as the server's. */
export async function readLogo(id: string): Promise<string> {
  const key = `logo:${id}`;
  const copy = saved.get<string>(key);
  if (copy) return copy;
  const { bytes, type } = await fetchFile('/v1/clinic/logo');
  const logo = `data:${type};base64,${toBase64(bytes)}`;
  saved.put(key, logo);
  return logo;
}

export const readLatestPrescription = (patientId: string): Promise<LatestPrescription> =>
  read(`/v1/patients/${patientId}/prescription`);

/** A saved reply still says which day it came from. The phone knows better. */
const datedToday = <T extends { today: string }>(reply: T): T => ({ ...reply, today: phoneClock().today });

const known: Known = {
  get me() {
    const state = sessionStore.getState();
    return state.status === 'signedIn' ? state.session.user : { id: '', name: '' };
  },
  get fields() {
    return saved.get<Setup>('/v1/setup')?.fields ?? [];
  },
  patient: (id) => showPatient(saved.get<Patient>(patientKey(id)), id, outbox.waiting()),
  doctor: (id) => saved.get<{ doctors: Doctor[] }>('/v1/doctors')?.doctors.find((doctor) => doctor.id === id) ?? null,
};

const keepPatients = (patients: readonly Patient[]) =>
  saved.putAll(patients.map((patient) => [patientKey(patient.id), patient]));
const keepAppointments = (visits: readonly Appointment[]) =>
  saved.putAll(visits.map((visit) => [appointmentKey(visit.id), visit]));

export async function readDoctors(): Promise<{ today: string; doctors: Doctor[] }> {
  const reply = await read<{ today: string; doctors: Doctor[] }>('/v1/doctors');
  return connection.isOnline() ? reply : datedToday(reply);
}

type PatientPage = { patient: Patient; sameNumber: Patient[] };

export async function readPatient(id: string): Promise<PatientPage> {
  const path = `/v1/patients/${id}`;
  const page = await readOr<PatientPage>(
    async () => {
      const reply = await ask<PatientPage>(path);
      saved.put(path, reply);
      keepPatients([reply.patient]);
      return reply;
    },
    () => {
      const patient = known.patient(id);
      return patient && { patient, sameNumber: saved.get<PatientPage>(path)?.sameNumber ?? [] };
    },
  );
  return { ...page, patient: showPatient(page.patient, id, outbox.waiting())! };
}

type SearchResult = { patients: Patient[]; more: boolean } & MaybeIncomplete;
const SEARCH_LIMIT = 30;

export async function searchPatients(text: string): Promise<SearchResult> {
  const found = await readOr<SearchResult>(
    async () => {
      const reply = await ask<SearchResult>('/v1/patients/search', { method: 'POST', body: { text } });
      keepPatients(reply.patients);
      return reply;
    },
    () => {
      const all = saved.list<Patient>(patientKey('')).filter((patient) => matchesSearch(patient, text));
      // As online, someone removed from the list shows up only when looked for.
      const matches = text ? all : all.filter(({ archived }) => !archived);
      return { patients: matches.slice(0, SEARCH_LIMIT), more: matches.length > SEARCH_LIMIT, incomplete: true };
    },
  );
  return { ...found, patients: showSearch(found.patients, text, outbox.waiting()) };
}

type Day = { today: string; date: string; appointments: Appointment[] } & MaybeIncomplete;

export async function readDay(date: string | null): Promise<Day> {
  const day = await readOr<Day>(
    async () => {
      const reply = await ask<Day>(date ? dayPath(date) : '/v1/appointments');
      saved.put(dayPath(reply.date), reply);
      keepAppointments(reply.appointments);
      return reply;
    },
    () => {
      const { today } = phoneClock();
      const wanted = date ?? today;
      const copy = saved.get<Day>(dayPath(wanted));
      if (!copy) return { today, date: wanted, appointments: [], incomplete: true };
      const newest = copy.appointments.map((visit) => saved.get<Appointment>(appointmentKey(visit.id)) ?? visit);
      return { ...copy, today, appointments: newest.filter((visit) => visit.date === wanted) };
    },
  );
  const belongs = (visit: Appointment) => visit.date === day.date;
  return { ...day, appointments: showAppointments(day.appointments, belongs, outbox.waiting(), known) };
}

export async function readAppointment(id: string): Promise<{ today: string; appointment: Appointment }> {
  type Reply = { today: string; appointment: Appointment };
  const reply = await readOr<Reply>(
    async () => {
      const live = await ask<Reply>(`/v1/appointments/${id}`);
      keepAppointments([live.appointment]);
      return live;
    },
    () => {
      const appointment = showAppointment(saved.get(appointmentKey(id)), id, outbox.waiting(), known);
      return appointment && { today: phoneClock().today, appointment };
    },
  );
  return { ...reply, appointment: showAppointment(reply.appointment, id, outbox.waiting(), known)! };
}

type PatientVisits = { today: string; appointments: Appointment[] } & MaybeIncomplete;

export async function readPatientVisits(patientId: string): Promise<PatientVisits> {
  const path = `/v1/patients/${patientId}/appointments`;
  const reply = await readOr<PatientVisits>(
    async () => {
      const live = await ask<PatientVisits>(path);
      saved.put(path, live);
      keepAppointments(live.appointments);
      return live;
    },
    () => {
      const copy = saved.get<PatientVisits>(path);
      const missing = { today: '', appointments: [], ...(!isNew(patientId) && { incomplete: true as const }) };
      return datedToday(copy ?? missing);
    },
  );
  const belongs = (visit: Appointment) => visit.patient.id === patientId;
  return { ...reply, appointments: showAppointments(reply.appointments, belongs, outbox.waiting(), known) };
}

export async function readSlots(doctorId: string, date: string): Promise<OpenSession[]> {
  const { sessions } = await read<{ sessions: OpenSession[] }>(`/v1/slots?doctorId=${doctorId}&date=${date}`);
  if (connection.isOnline() && outbox.waiting().length === 0) return sessions;
  return showSlots(sessions, { doctorId, date }, outbox.waiting(), phoneClock());
}

export const readRecord = async (patientId: string): Promise<PatientRecord> =>
  showRecord(
    await readAbout<PatientRecord>(patientId, 'record', { today: '', visits: [], treatments: [], conditions: [], prescriptions: [], files: [], history: null }),
    patientId,
    outbox.waiting(),
    known,
  );

export const readAccount = async (patientId: string): Promise<Account> =>
  showAccount(
    await readAbout<Account>(patientId, 'account', { today: '', due: 0, advance: 0, onlineAdvance: 0, bills: [], receipts: [], unbilled: [] }),
    patientId,
    outbox.waiting(),
    known,
  );

/** Part of a patient's history. Without a copy, work can go on, but the gap is always pointed out. */
function readAbout<T extends { today: string } & MaybeIncomplete>(patientId: string, part: string, empty: T): Promise<T> {
  const path = `/v1/patients/${patientId}/${part}`;
  return readOr(
    () => ask<T>(path).then((reply) => (saved.put(path, reply), reply)),
    () => datedToday(saved.get<T>(path) ?? { ...empty, ...(!isNew(patientId) && { incomplete: true }) }),
  );
}

/** Whether the server has never heard of a patient, which makes an empty history the whole truth. */
const isNew = (patientId: string) =>
  outbox.waiting().some(({ type, input }) => type === 'add_patient' && input.id === patientId);

/** Whose change it is, in words that still make sense when the change is looked at days later. */
export function nameOf<Type extends OfflineType>(type: Type, input: OfflineInputs[Type]): string {
  if ('details' in input) return input.details.fullName;
  if ('patientId' in input) return known.patient(input.patientId)?.fullName ?? 'Patient';
  const { id } = input as { id: string; status?: AppointmentStatus };
  return showAppointment(saved.get(appointmentKey(id)), id, outbox.waiting(), known)?.patient.fullName ?? 'Patient';
}
