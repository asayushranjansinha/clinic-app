// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import { addDays, addMinutes, BOOK_AHEAD_DAYS, compareInQueue, isOpen } from '@clinic/shared';
import { AppError } from '../../common/errors.ts';
import { clinicNow } from '../../db/clinic-time.ts';
import type { Pool } from '../../db/pool.ts';
import { listDay } from '../appointments/appointments.repository.ts';
import type { Slots } from '../appointments/appointments.schemas.ts';
import { findSlots } from '../appointments/appointments.service.ts';
import type { OperationRequest } from '../operations/operations.schemas.ts';
import { runOnce } from '../operations/operations.service.ts';
import { findDoctor, listDoctors } from '../schedule/schedule.repository.ts';
import type { Session } from '../sessions/sessions.schemas.ts';
import type { MyDoctors, MyVisit, Queue } from './me.schemas.ts';
import * as visits from './my-visits.repository.ts';
import { patientOperations } from './registry.ts';

const VISITS = 100;
/** For a doctor who sees people outside their usual hours. */
const USUAL_MINUTES = 15;

/** Runs a change by a patient. Staff changes have their own list, so neither side can use the other's. */
export async function change(db: Pool, session: Session, request: OperationRequest): Promise<unknown> {
  const operation = patientOperations.get(request.type);
  if (!operation) throw new AppError('invalid_input', 'Unknown operation.');
  return runOnce(db, session, request, operation);
}

export async function getMyVisits(
  db: Pool,
  userId: string,
): Promise<{ today: string; noticeHours: number; visits: MyVisit[] }> {
  const [{ today }, noticeHours, mine] = await Promise.all([
    clinicNow(db),
    visits.findNoticeHours(db),
    visits.listMyVisits(db, userId, VISITS),
  ]);
  return { today, noticeHours, visits: mine };
}

export async function getMyDoctors(db: Pool): Promise<MyDoctors> {
  const [{ today }, doctors] = await Promise.all([clinicNow(db), listDoctors(db)]);
  const seeing = doctors.filter(({ hours }) => hours.length > 0);
  const withoutReasons = seeing.map((doctor) => ({
    ...doctor,
    timeOff: doctor.timeOff.map((off) => ({ ...off, reason: null })),
  }));
  return { today, lastDay: addDays(today, BOOK_AHEAD_DAYS), doctors: withoutReasons };
}

/** `visitId` is the visit being moved, whose own time counts as free. */
export async function getMySlots(
  db: Pool,
  userId: string,
  { doctorId, date, visitId }: { doctorId: string; date: string; visitId?: string | undefined },
): Promise<Slots> {
  const isMine = visitId !== undefined && (await visits.findMyVisit(db, userId, visitId)) !== null;
  return findSlots(db, { doctorId, date, except: isMine ? visitId : null });
}

/** Where a patient stands in today's queue, without saying anything about the others in it. */
export async function getQueue(db: Pool, userId: string, visitId: string): Promise<Queue> {
  const mine = await visits.findMyVisit(db, userId, visitId);
  if (!mine) throw new AppError('not_found', 'We could not find that visit.');
  const { today, time } = await clinicNow(db);
  if (mine.date !== today || !isOpen(mine.status) || mine.status === 'requested') return null;

  const [day, doctor] = await Promise.all([listDay(db, today), findDoctor(db, mine.doctor.id)]);
  const open = day
    .filter((visit) => visit.doctor.id === mine.doctor.id && isOpen(visit.status) && visit.status !== 'requested')
    .sort(compareInQueue);
  const withDoctor = open.find(({ status }) => status === 'with_doctor');
  const nowSeeing = withDoctor?.tokenNo ?? null;
  if (mine.status === 'with_doctor') return { ahead: 0, nowSeeing, expectedAt: null, lateMinutes: 0 };

  const position = open.findIndex(({ id }) => id === mine.id);
  const ahead = open.filter((visit, index) => index < position || visit.status === 'with_doctor').length;
  const session = doctor?.hours.find(({ opensAt, closesAt }) => opensAt <= mine.startsAt && mine.startsAt < closesAt);
  const delay = doctor?.delay;
  const lateMinutes = delay && mine.startsAt < delay.until ? delay.minutes : 0;
  const planned = addMinutes(mine.startsAt, lateMinutes);
  const startsAt = planned > time ? planned : time;
  // Someone with a fixed time waits for those before them only from now on, not from their own time.
  const from = mine.tokenNo === null ? time : startsAt;
  const reached = addMinutes(from, ahead * (session?.slotMinutes ?? USUAL_MINUTES));
  const expectedAt = reached > startsAt ? reached : startsAt;
  return { ahead, nowSeeing, expectedAt: expectedAt < '24:00' ? expectedAt : null, lateMinutes };
}
