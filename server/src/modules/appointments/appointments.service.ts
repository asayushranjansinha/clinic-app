// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import { freeTimes, hoursOn } from '@clinic/shared';
import { AppError } from '../../common/errors.ts';
import { clinicNow } from '../../db/clinic-time.ts';
import type { Pool, Queryable } from '../../db/pool.ts';
import { findDoctor } from '../schedule/schedule.repository.ts';
import * as appointments from './appointments.repository.ts';
import type { Appointment, Slots } from './appointments.schemas.ts';

/** Enough to see how someone has been coming, without reading years of visits. */
const PATIENT_VISITS = 30;

export async function getDay(
  db: Pool,
  date?: string,
): Promise<{ today: string; date: string; appointments: Appointment[] }> {
  const { today } = await clinicNow(db);
  const day = date ?? today;
  return { today, date: day, appointments: await appointments.listDay(db, day) };
}

export async function getAppointment(db: Pool, id: string): Promise<{ today: string; appointment: Appointment }> {
  const [{ today }, appointment] = await Promise.all([clinicNow(db), appointments.findAppointment(db, id)]);
  if (!appointment) throw new AppError('not_found', 'We could not find that visit.');
  return { today, appointment };
}

export async function getPatientVisits(
  db: Pool,
  patientId: string,
): Promise<{ today: string; appointments: Appointment[] }> {
  const [{ today }, visits] = await Promise.all([
    clinicNow(db),
    appointments.listForPatient(db, patientId, PATIENT_VISITS),
  ]);
  return { today, appointments: visits };
}

/**
 * What can still be booked with a doctor on a day. `except` is a visit being moved, whose own
 * time is free. `at` is the moment the person chose, which decides what had already passed.
 */
export async function findSlots(
  db: Queryable,
  { doctorId, date, except = null, at = null }: { doctorId: string; date: string; except?: string | null; at?: Date | null },
): Promise<Slots> {
  const doctor = await findDoctor(db, doctorId);
  if (!doctor) throw new AppError('not_found', 'We could not find that doctor.');
  const now = await clinicNow(db, at);
  if (date < now.today) return { sessions: [] };
  const notBefore = date === now.today ? now.time : null;
  const taken = await appointments.listTaken(db, { doctorId, date, except });

  const sessions: Slots['sessions'] = [];
  for (const session of hoursOn(doctor, date)) {
    if (notBefore !== null && session.closesAt <= notBefore) continue;
    const { id: hoursId, opensAt, closesAt, bookingMode, maxTokens } = session;
    const isToken = bookingMode === 'token';
    const used = isToken ? (await appointments.countTokens(db, hoursId, date)).used : 0;
    sessions.push({
      hoursId,
      opensAt,
      closesAt,
      bookingMode,
      times: isToken ? [] : freeTimes(session, { date, timeOff: doctor.timeOff, taken, notBefore }),
      tokensLeft: isToken ? Math.max(0, (maxTokens ?? 0) - used) : 0,
    });
  }
  return { sessions };
}
