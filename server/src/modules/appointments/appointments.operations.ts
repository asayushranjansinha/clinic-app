// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import { type AppointmentStatus, canMove, nextStatuses } from '@clinic/shared';
import { AppError } from '../../common/errors.ts';
import { clinicNow } from '../../db/clinic-time.ts';
import type { Queryable } from '../../db/pool.ts';
import { queueVisitNews } from '../messages/messages.service.ts';
import { queueTurnNews } from '../notifications/notifications.service.ts';
import { operation } from '../operations/operation.ts';
import { findPatient } from '../patients/patients.repository.ts';
import * as appointments from './appointments.repository.ts';
import { bookInput, moveInput, statusInput, urgentInput } from './appointments.schemas.ts';
import { findPlace, refuseIfTaken, refuseSecondVisit, requireUnchanged, summaryOf } from './booking.ts';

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
        status: when.kind === 'now' ? 'arrived' : 'booked',
        bookedBy: session.user.id,
        at,
      }),
    );
    await audit({ action: 'appointment.booked', entity: 'appointment', entityId: id, after: summaryOf(after) });
    if (after.status === 'booked') await queueVisitNews(tx, 'visit_booked', id, session.user.id);
    return { id, tokenNo: after.tokenNo };
  },
});

export const moveAppointment = operation({
  permission: 'schedule.manage',
  input: moveInput,
  async run({ tx, session, at, audit }, { id, version, doctorId, when }) {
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
    // A request has no time of its own yet. Its patient hears once the clinic says yes.
    if (after.status === 'booked') await queueVisitNews(tx, 'visit_moved', id, session.user.id);
    return { tokenNo: after.tokenNo };
  },
});

export const setAppointmentStatus = operation({
  permission: 'schedule.manage',
  input: statusInput,
  async run({ tx, session, at, audit }, { id, version, status }) {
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
    const isConfirmed = before.status === 'requested' && status === 'booked';
    await audit({
      action: isConfirmed ? 'appointment.confirmed' : ACTION[status],
      entity: 'appointment',
      entityId: id,
      before: { status: before.status },
      after: { status },
    });
    if (isConfirmed) await queueVisitNews(tx, 'visit_booked', id, session.user.id);
    // Someone already here hears it at the desk.
    if (status === 'cancelled' && canMove(before.status)) await queueVisitNews(tx, 'visit_cancelled', id, session.user.id);
    if (status === 'with_doctor' || status === 'done') await tellNext(tx, after.doctor.id, at);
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

/** A queue that moved while the phone was without internet says nothing about now. */
async function tellNext(tx: Queryable, doctorId: string, movedAt: Date): Promise<void> {
  if (Date.now() - movedAt.getTime() < 5 * 60 * 1000) await queueTurnNews(tx, doctorId);
}

const ACTION: Record<AppointmentStatus, string> = {
  requested: 'appointment.requested',
  booked: 'appointment.expected',
  arrived: 'appointment.arrived',
  with_doctor: 'appointment.called_in',
  done: 'appointment.done',
  no_show: 'appointment.missed',
  cancelled: 'appointment.cancelled',
};
