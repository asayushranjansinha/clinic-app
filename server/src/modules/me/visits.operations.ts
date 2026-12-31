// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import { addDays, BOOK_AHEAD_DAYS } from '@clinic/shared';
import { AppError } from '../../common/errors.ts';
import { clinicNow } from '../../db/clinic-time.ts';
import type { Queryable } from '../../db/pool.ts';
import * as appointments from '../appointments/appointments.repository.ts';
import type { Appointment } from '../appointments/appointments.schemas.ts';
import { findPlace, refuseIfTaken, refuseSecondVisit, requireUnchanged, summaryOf } from '../appointments/booking.ts';
import { dropNews, queueCancelledNews, queueRequestNews } from '../notifications/notifications.service.ts';
import { patientOperation } from '../operations/operation.ts';
import { bookVisitInput, cancelVisitInput, moveVisitInput } from './me.schemas.ts';
import { requirePerson } from './people.operations.ts';
import * as visits from './my-visits.repository.ts';

const MAX_COMING = 2;

/** A patient the clinic knows gets the time at once. Anyone else holds it until staff say yes. */
export const bookVisit = patientOperation({
  input: bookVisitInput,
  async run({ tx, session: { user }, at, audit }, { id, personId, doctorId, when, reason }) {
    const person = await requirePerson(tx, user.id, personId);
    const coming = await visits.countComing(tx, { userId: user.id, patientId: personId });
    if (coming.ofPatient >= MAX_COMING) {
      throw new AppError('conflict', `${person.fullName} already has ${MAX_COMING} visits coming up. Cancel one to book another.`);
    }
    if (!person.confirmed && coming.requested >= MAX_COMING) {
      throw new AppError('conflict', 'The clinic still has to answer your earlier requests. Please wait, or call them.');
    }
    await refuseTooFarAhead(tx, when.date);
    const place = await findPlace(tx, { doctorId, when, urgent: false, at });
    await refuseSecondVisit(tx, { patientId: personId, doctorId, date: place.date, except: null });
    const status = person.confirmed ? 'booked' : 'requested';
    const after = await refuseIfTaken(() =>
      appointments.insertAppointment(tx, {
        id,
        patientId: personId,
        doctorId,
        place,
        reason,
        urgent: false,
        status,
        bookedBy: user.id,
        at,
      }),
    );
    await audit({ action: `appointment.${status}`, entity: 'appointment', entityId: id, after: summaryOf(after) });
    if (status === 'requested') await queueRequestNews(tx, id);
    return { id, status, tokenNo: after.tokenNo };
  },
});

export const moveVisit = patientOperation({
  input: moveVisitInput,
  async run({ tx, session: { user }, at, audit }, { id, version, when }) {
    const before = await requireChangeable(tx, user.id, id, version);
    await refuseTooFarAhead(tx, when.date);
    const doctorId = before.doctor.id;
    const place = await findPlace(tx, { doctorId, when, urgent: false, at, except: id });
    await refuseSecondVisit(tx, { patientId: before.patient.id, doctorId, date: place.date, except: id });
    let after = await refuseIfTaken(() => appointments.moveAppointment(tx, id, { doctorId, place }));
    // The clinic said yes to the old time, not to this one.
    const { confirmed } = await requirePerson(tx, user.id, before.patient.id);
    if (!confirmed && after.status === 'booked') after = await appointments.setStatus(tx, id, 'requested', at);
    await audit({
      action: 'appointment.moved',
      entity: 'appointment',
      entityId: id,
      before: summaryOf(before),
      after: summaryOf(after),
    });
    return { status: after.status, tokenNo: after.tokenNo };
  },
});

export const cancelVisit = patientOperation({
  input: cancelVisitInput,
  async run({ tx, session: { user }, at, audit }, { id, version }) {
    const before = await requireChangeable(tx, user.id, id, version);
    await appointments.setStatus(tx, id, 'cancelled', at);
    await audit({
      action: 'appointment.cancelled',
      entity: 'appointment',
      entityId: id,
      before: { status: before.status },
      after: { status: 'cancelled' },
    });
    await dropNews(tx, id);
    // A request nobody answered yet needs no more work.
    if (before.status === 'booked') await queueCancelledNews(tx, id);
    return {};
  },
});

async function requireChangeable(tx: Queryable, userId: string, id: string, version: number): Promise<Appointment> {
  const mine = await visits.findMyVisit(tx, userId, id);
  if (!mine) throw new AppError('not_found', 'We could not find that visit.');
  const visit = await requireUnchanged(tx, id, version);
  if (!mine.canChange) throw new AppError('conflict', 'It is too late to change this visit here. Please call the clinic.');
  return visit;
}

async function refuseTooFarAhead(tx: Queryable, date: string): Promise<void> {
  const { today } = await clinicNow(tx);
  if (date > addDays(today, BOOK_AHEAD_DAYS)) {
    throw new AppError('invalid_input', `You can book up to ${BOOK_AHEAD_DAYS} days ahead.`);
  }
}
