// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import { addMinutes, hoursOn } from '@clinic/shared';
import { AppError } from '../../common/errors.ts';
import { clinicNow } from '../../db/clinic-time.ts';
import type { Queryable } from '../../db/pool.ts';
import { violates } from '../../db/violations.ts';
import { findDoctor } from '../schedule/schedule.repository.ts';
import type { Doctor } from '../schedule/schedule.schemas.ts';
import * as appointments from './appointments.repository.ts';
import type { Appointment, BookInput } from './appointments.schemas.ts';
import { findSlots } from './appointments.service.ts';

// The rules of booking, the same for staff and for patients booking themselves.

/** How long a walk-in is expected to take when the doctor has no hours right now. */
const WALK_IN_MINUTES = 15;

const TIME_TAKEN = 'That time is no longer free. Please choose another.';

interface Wish {
  doctorId: string;
  when: BookInput['when'];
  urgent: boolean;
  /** When it was asked for. */
  at: Date;
  except?: string;
}

/** Turns what was asked for into a place in the doctor's day, or explains why there is none. */
export async function findPlace(tx: Queryable, { doctorId, when, urgent, at, except }: Wish): Promise<appointments.Place> {
  const doctor = await findDoctor(tx, doctorId);
  if (!doctor) throw new AppError('not_found', 'We could not find that doctor.');
  if (when.kind === 'now') return placeNow(tx, doctor, { urgent, at });

  const { date } = when;
  const { sessions } = await findSlots(tx, { doctorId, date, at, ...(except && { except }) });
  if (when.kind === 'time') {
    const session = sessions.find(({ times }) => times.includes(when.time));
    const hours = doctor.hours.find(({ id }) => id === session?.hoursId);
    if (!hours) throw new AppError('conflict', TIME_TAKEN);
    const endsAt = addMinutes(when.time, hours.slotMinutes);
    return { date, startsAt: when.time, endsAt, hoursId: null, tokenNo: null };
  }
  const session = sessions.find(({ hoursId, bookingMode }) => hoursId === when.hoursId && bookingMode === 'token');
  if (!session) throw new AppError('conflict', 'The doctor is not seeing patients then. Please choose another day.');
  if (session.tokensLeft === 0 && !urgent) throw new AppError('conflict', 'All tokens for these hours are given.');
  const { highest } = await appointments.countTokens(tx, session.hoursId, date);
  return {
    date,
    startsAt: session.opensAt,
    endsAt: session.closesAt,
    hoursId: session.hoursId,
    tokenNo: highest + 1,
  };
}

/**
 * Someone standing at the desk. They take the next token if the doctor uses them now,
 * and otherwise wait between the fixed times.
 */
async function placeNow(tx: Queryable, doctor: Doctor, { urgent, at }: Pick<Wish, 'urgent' | 'at'>): Promise<appointments.Place> {
  const { today, time } = await clinicNow(tx, at);
  const session = hoursOn(doctor, today).find(({ closesAt }) => closesAt > time);
  if (session?.bookingMode === 'token') {
    const when = { kind: 'token', date: today, hoursId: session.id } as const;
    return findPlace(tx, { doctorId: doctor.id, when, urgent, at });
  }
  const end = addMinutes(time, session?.slotMinutes ?? WALK_IN_MINUTES);
  // The day ends at midnight, even for a visit that starts just before it.
  return { date: today, startsAt: time, endsAt: end < '24:00' ? end : '24:00', hoursId: null, tokenNo: null };
}

export async function requireUnchanged(tx: Queryable, id: string, version: number): Promise<Appointment> {
  const found = await appointments.lockAppointment(tx, id);
  if (!found) throw new AppError('not_found', 'We could not find that visit.');
  if (found.version !== version) {
    throw new AppError('conflict', 'Someone else just changed this visit. Check it and try again.');
  }
  return found;
}

export async function refuseSecondVisit(
  tx: Queryable,
  visit: { patientId: string; doctorId: string; date: string; except: string | null },
): Promise<void> {
  if (await appointments.hasOpenVisit(tx, visit)) {
    throw new AppError('conflict', 'There is already a visit with this doctor on that day.');
  }
}

/** The database has the last word on double booking. This puts its refusal in plain words. */
export async function refuseIfTaken<T>(save: () => Promise<T>, message = TIME_TAKEN): Promise<T> {
  try {
    return await save();
  } catch (error) {
    if (violates(error, 'doctor_not_double_booked')) throw new AppError('conflict', message);
    throw error;
  }
}

/** What the log needs. Patient details stay in the patient's own record. */
export function summaryOf({ patient, doctor, ...visit }: Appointment): object {
  return { ...visit, patientId: patient.id, doctorId: doctor.id };
}
