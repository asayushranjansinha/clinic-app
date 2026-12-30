// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import { addMinutes, type AppointmentStatus, canMove, hoursOn, nextStatuses } from '@clinic/shared';
import { AppError } from '../../common/errors.ts';
import { clinicNow } from '../../db/clinic-time.ts';
import type { Queryable } from '../../db/pool.ts';
import { violates } from '../../db/violations.ts';
import { operation } from '../operations/operation.ts';
import { findPatient } from '../patients/patients.repository.ts';
import { findDoctor } from '../schedule/schedule.repository.ts';
import type { Doctor } from '../schedule/schedule.schemas.ts';
import * as appointments from './appointments.repository.ts';
import { type Appointment, type BookInput, bookInput, moveInput, statusInput, urgentInput } from './appointments.schemas.ts';
import { findSlots } from './appointments.service.ts';

/** How long a walk-in is expected to take when the doctor has no hours right now. */
const WALK_IN_MINUTES = 15;

const TIME_TAKEN = 'That time is no longer free. Please choose another.';

export const bookAppointment = operation({
  permission: 'schedule.manage',
  input: bookInput,
  async run({ tx, session, at, audit }, { id, patientId, doctorId, when, reason, urgent }) {
    const patient = await findPatient(tx, patientId);
    if (!patient || patient.archived) throw new AppError('not_found', 'This patient is not in the patient list.');
    const place = await findPlace(tx, { doctorId, when, urgent, at });
    await refuseSecondVisit(tx, { patientId, doctorId, date: place.date, except: null });
    const after = await refuseIfTaken(() =>
      appointments.insertAppointment(tx, {
        id,
        patientId,
        doctorId,
        place,
        reason,
        urgent,
        walkIn: when.kind === 'now',
        bookedBy: session.user.id,
        at,
      }),
    );
    await audit({ action: 'appointment.booked', entity: 'appointment', entityId: id, after: summaryOf(after) });
    return { id, tokenNo: after.tokenNo };
  },
});

export const moveAppointment = operation({
  permission: 'schedule.manage',
  input: moveInput,
  async run({ tx, at, audit }, { id, version, doctorId, when }) {
    const before = await requireUnchanged(tx, id, version);
    if (!canMove(before.status)) throw new AppError('conflict', 'Only a visit still to come can be moved.');
    const place = await findPlace(tx, { doctorId, when, urgent: false, at, except: id });
    await refuseSecondVisit(tx, { patientId: before.patient.id, doctorId, date: place.date, except: id });
    const after = await refuseIfTaken(() => appointments.moveAppointment(tx, id, { doctorId, place }));
    await audit({
      action: 'appointment.moved',
      entity: 'appointment',
      entityId: id,
      before: summaryOf(before),
      after: summaryOf(after),
    });
    return { tokenNo: after.tokenNo };
  },
});

export const setAppointmentStatus = operation({
  permission: 'schedule.manage',
  input: statusInput,
  async run({ tx, at, audit }, { id, version, status }) {
    const before = await requireUnchanged(tx, id, version);
    const { today } = await clinicNow(tx, at);
    if (!nextStatuses(before, today).includes(status)) {
      throw new AppError('conflict', 'This visit has already moved on. Open it to see where it is now.');
    }
    // A missed visit gives up its time, so coming back to it can find the time taken.
    const after = await refuseIfTaken(
      () => appointments.setStatus(tx, id, status, at),
      'That time was given to someone else. Please add them as here now.',
    );
    await audit({
      action: ACTION[status],
      entity: 'appointment',
      entityId: id,
      before: { status: before.status },
      after: { status },
    });
    return { version: after.version };
  },
});

export const setAppointmentUrgent = operation({
  permission: 'schedule.manage',
  input: urgentInput,
  async run({ tx, audit }, { id, version, urgent }) {
    const before = await requireUnchanged(tx, id, version);
    const after = await appointments.setUrgent(tx, id, urgent);
    const action = urgent ? 'appointment.urgent' : 'appointment.not_urgent';
    await audit({ action, entity: 'appointment', entityId: id, before: { urgent: before.urgent }, after: { urgent } });
    return { version: after.version };
  },
});

const ACTION: Record<AppointmentStatus, string> = {
  requested: 'appointment.requested',
  booked: 'appointment.expected',
  arrived: 'appointment.arrived',
  with_doctor: 'appointment.called_in',
  done: 'appointment.done',
  no_show: 'appointment.missed',
  cancelled: 'appointment.cancelled',
};

interface Wish {
  doctorId: string;
  when: BookInput['when'];
  urgent: boolean;
  /** When it was asked for. */
  at: Date;
  except?: string;
}

/** Turns what was asked for into a place in the doctor's day, or explains why there is none. */
async function findPlace(tx: Queryable, { doctorId, when, urgent, at, except }: Wish): Promise<appointments.Place> {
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

async function requireUnchanged(tx: Queryable, id: string, version: number): Promise<Appointment> {
  const found = await appointments.lockAppointment(tx, id);
  if (!found) throw new AppError('not_found', 'We could not find that visit.');
  if (found.version !== version) {
    throw new AppError('conflict', 'Someone else just changed this visit. Check it and try again.');
  }
  return found;
}

async function refuseSecondVisit(
  tx: Queryable,
  visit: { patientId: string; doctorId: string; date: string; except: string | null },
): Promise<void> {
  if (await appointments.hasOpenVisit(tx, visit)) {
    throw new AppError('conflict', 'This patient already has a visit with this doctor on that day.');
  }
}

/** The database has the last word on double booking. This puts its refusal in plain words. */
async function refuseIfTaken<T>(save: () => Promise<T>, message = TIME_TAKEN): Promise<T> {
  try {
    return await save();
  } catch (error) {
    if (violates(error, 'doctor_not_double_booked')) throw new AppError('conflict', message);
    throw error;
  }
}

/** What the log needs. Patient details stay in the patient's own record. */
function summaryOf({ patient, doctor, ...visit }: Appointment): object {
  return { ...visit, patientId: patient.id, doctorId: doctor.id };
}
