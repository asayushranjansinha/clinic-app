// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import { findReadingPart, findWrongAnswer, type FormField, type Reading, readingTypesOf } from '@clinic/shared';
import { AppError } from '../../common/errors.ts';
import { clinicNow } from '../../db/clinic-time.ts';
import type { Queryable } from '../../db/pool.ts';
import { violates } from '../../db/violations.ts';
import { lockAppointment, setStatus } from '../appointments/appointments.repository.ts';
import { dropNews, queueAdviceNews } from '../notifications/notifications.service.ts';
import { operation } from '../operations/operation.ts';
import { findPatient } from '../patients/patients.repository.ts';
import type { Session } from '../sessions/sessions.schemas.ts';
import { type SaveVisitInput, saveVisitInput, shareVisitInput, type Visit } from './clinical.schemas.ts';
import { findVisitForm } from './setups.repository.ts';
import { lockTreatment } from './treatments.repository.ts';
import * as visits from './visits.repository.ts';

/**
 * Saves everything a doctor wrote about a visit, as often as they like. Finishing also
 * closes the appointment. Corrections afterwards are allowed and kept in the log.
 */
export const saveVisit = operation({
  permission: 'clinical.write',
  input: saveVisitInput,
  async run({ tx, session, at, audit }, input) {
    const before = (await visits.lockVisit(tx, input.id)) ?? null;
    if (before) refuseUnlessOwn(before, input, session);
    const fields = before ? before.fields : await startVisit(tx, session, input, at);

    const wrong = findWrongAnswer(fields, input.answers);
    if (wrong) throw new AppError('invalid_input', `Please check the answer to "${wrong}".`);
    checkReadings(fields, input.readings);
    await checkWork(tx, session, input, before);
    const { today } = await clinicNow(tx, at);
    if (input.returnBy && input.returnBy <= today && input.returnBy !== before?.returnBy) {
      throw new AppError('invalid_input', 'The day to come back has to be after today.');
    }

    const after = await visits.writeVisit(tx, input, at);
    if (input.appointmentId) await moveAppointment(tx, input.appointmentId, { finished: after.finished, at });
    const action = !before?.finished && after.finished ? 'visit.finished' : before ? 'visit.updated' : 'visit.started';
    await audit({
      action,
      entity: 'patient',
      entityId: input.patientId,
      before: before && summaryOf(before),
      after: summaryOf(after),
    });
    return { version: after.version };
  },
});

/** Once shared, later corrections reach the patient too. */
export const shareVisit = operation({
  permission: 'clinical.write',
  input: shareVisitInput,
  async run({ tx, session, audit }, { id, shared }) {
    const visit = await visits.lockVisit(tx, id);
    if (!visit) throw new AppError('not_found', 'We could not find these notes.');
    if (visit.doctor.id !== session.user.id) throw new AppError('not_allowed', `Only ${visit.doctor.name} can share these notes.`);
    if (visit.shared === shared) return {};
    if (shared && !visit.finished) throw new AppError('conflict', 'Finish the visit first, then share it.');
    if (shared && !visit.patientSummary && visit.readings.length === 0) {
      throw new AppError('conflict', 'There is nothing to share yet. Write a note for the patient first.');
    }
    await visits.setShared(tx, id, shared);
    if (shared) await queueAdviceNews(tx, visit.patientId, id);
    else await dropNews(tx, id);
    const action = shared ? 'visit.shared' : 'visit.unshared';
    await audit({ action, entity: 'patient', entityId: visit.patientId, before: { id, shared: !shared }, after: { id, shared } });
    return {};
  },
});

function refuseUnlessOwn(visit: Visit, input: SaveVisitInput, session: Session): void {
  if (visit.doctor.id !== session.user.id) {
    throw new AppError('not_allowed', `Only ${visit.doctor.name} can change these notes.`);
  }
  if (visit.version !== input.version) {
    throw new AppError('conflict', 'These notes were changed on another phone. Open them again to see what is new.');
  }
  if (visit.patientId !== input.patientId || visit.appointmentId !== input.appointmentId) {
    throw new AppError('invalid_input', 'These notes belong to another visit.');
  }
}

/** Creates the visit and returns the questions of the doctor's specialty. */
async function startVisit(tx: Queryable, session: Session, input: SaveVisitInput, at: Date): Promise<FormField[]> {
  const { patientId, appointmentId } = input;
  if (input.version !== 0) throw new AppError('not_found', 'We could not find these notes.');
  const patient = await findPatient(tx, patientId);
  if (!patient) throw new AppError('not_found', 'We could not find that patient.');
  if (patient.archived) throw new AppError('conflict', 'This patient was removed from the list. Add them back first.');
  if (appointmentId) {
    const appointment = await lockAppointment(tx, appointmentId);
    const { today } = await clinicNow(tx, at);
    if (!appointment || appointment.patient.id !== patientId) {
      throw new AppError('not_found', 'We could not find that visit.');
    }
    if (appointment.date > today) throw new AppError('conflict', 'The day of this visit has not come yet.');
    if (['requested', 'no_show', 'cancelled'].includes(appointment.status)) {
      throw new AppError('conflict', 'This visit is not going on. Mark the patient as arrived first.');
    }
  }
  const form = await findVisitForm(tx, session.user.specialty);
  try {
    await visits.insertVisit(tx, {
      id: input.id,
      patientId,
      doctorId: session.user.id,
      appointmentId,
      formId: form?.id ?? null,
      at,
    });
  } catch (error) {
    if (violates(error, 'visits_appointment_id_key')) {
      throw new AppError('conflict', 'Someone already started notes for this visit. Open those to continue.');
    }
    throw error;
  }
  return form?.fields ?? [];
}

function checkReadings(fields: FormField[], readings: Reading[]): void {
  const asked = readingTypesOf(fields);
  const given = readings.map(({ type }) => type);
  if (new Set(given).size !== given.length || !given.every((type) => asked.includes(type))) {
    throw new AppError('invalid_input', 'One of the readings does not belong to this form.');
  }
  for (const { type, value } of readings) {
    const { label, min, max } = findReadingPart(type)!;
    if (value < min || value > max) {
      throw new AppError('invalid_input', `Please check "${label}". It should be between ${min} and ${max}.`);
    }
  }
}

/**
 * Only treatments of the doctor's own specialty, which the patient has agreed to, can move on.
 * One already in this visit may stay.
 */
async function checkWork(
  tx: Queryable,
  session: Session,
  { patientId, work }: SaveVisitInput,
  before: Visit | null,
): Promise<void> {
  const ids = work.map(({ treatmentId }) => treatmentId);
  if (new Set(ids).size !== ids.length) throw new AppError('invalid_input', 'A treatment is listed twice.');
  for (const id of ids) {
    const treatment = await lockTreatment(tx, id);
    if (!treatment || treatment.patientId !== patientId) {
      throw new AppError('not_found', 'We could not find that treatment.');
    }
    const isKept = before?.work.some(({ treatmentId }) => treatmentId === id);
    if (treatment.specialty !== session.user.specialty && !isKept) {
      throw new AppError('not_allowed', `"${treatment.title}" belongs to another kind of doctor.`);
    }
    if (treatment.status !== 'active' && !isKept) {
      throw new AppError('conflict', `"${treatment.title}" is not going on. Start it first.`);
    }
  }
}

/** Keeps the day's list in step with what the doctor is doing. */
async function moveAppointment(tx: Queryable, id: string, { finished, at }: { finished: boolean; at: Date }): Promise<void> {
  const { status } = (await lockAppointment(tx, id))!;
  if (finished && status !== 'done') await setStatus(tx, id, 'done', at);
  if (!finished && (status === 'booked' || status === 'arrived')) await setStatus(tx, id, 'with_doctor', at);
}

/** What the log keeps. The questions are left out, as the form itself never changes. */
function summaryOf({ fields: _, doctor, ...visit }: Visit): object {
  return { ...visit, doctorId: doctor.id };
}
