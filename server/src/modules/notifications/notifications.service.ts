// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import { addMinutes, compareInQueue, formatMoney, isOpen } from '@clinic/shared';
import { clinicNow } from '../../db/clinic-time.ts';
import type { Queryable } from '../../db/pool.ts';
import { listDay } from '../appointments/appointments.repository.ts';
import type { Appointment } from '../appointments/appointments.schemas.ts';
import * as notifications from './notifications.repository.ts';

/** Time to take back a wrong tap before anyone hears about it. */
const NEWS_WAIT_SECONDS = 30;
const DAY_MINUTES = 24 * 60;

/** How many people are still to be seen when a patient hears that their turn is near. */
const NEAR = 2;
/** Someone booked for later than this is not waiting yet, however short the queue. */
const NEAR_MINUTES = 30;
const NEAR_USEFUL_MINUTES = 15;

/** Everyone a doctor still has to see on a day, in order. */
export const queueOf = (day: Appointment[], doctorId: string): Appointment[] =>
  day
    .filter(({ doctor, status }) => doctor.id === doctorId && isOpen(status) && status !== 'requested')
    .sort(compareInQueue);

const DOCUMENT = { kind: 'document', body: 'You have a new document. Open the app to see it.' };
const ADVICE = { kind: 'advice', body: 'Your doctor has written to you. Open the app to read it.' };
const BILL = { kind: 'bill', body: 'You have a new bill. Open the app to see it.' };

export const queueDocumentNews = (tx: Queryable, patientId: string, fileId: string) =>
  queueRecordNews(tx, patientId, fileId, DOCUMENT, `/my/people/${patientId}`);

export const queueAdviceNews = (tx: Queryable, patientId: string, visitId: string) =>
  queueRecordNews(tx, patientId, visitId, ADVICE, `/my/people/${patientId}/care/${visitId}`);

export const queueBillNews = (tx: Queryable, patientId: string, billId: string) =>
  queueRecordNews(tx, patientId, billId, BILL, `/my/people/${patientId}/money/${billId}`);

/** Only for patients the clinic has confirmed, as nobody else can open the record. */
async function queueRecordNews(
  tx: Queryable,
  patientId: string,
  sourceId: string,
  { kind, body }: { kind: string; body: string },
  link: string,
): Promise<void> {
  await notifications.insertForPatient(tx, patientId, { confirmedOnly: true }, {
    kind,
    title: await clinicName(tx),
    body,
    link,
    sourceId,
    dedupeKey: null,
    delaySeconds: NEWS_WAIT_SECONDS,
    usefulMinutes: 3 * DAY_MINUTES,
  });
}

/** For a file, note or bill that was taken back. */
export const dropNews = notifications.skipAbout;

/** Tells patients that they are among the next, once, as the queue moves up. */
export async function queueTurnNews(tx: Queryable, doctorId: string): Promise<void> {
  const { today, time } = await clinicNow(tx);
  const queue = queueOf(await listDay(tx, today), doctorId);
  const near = queue.slice(0, NEAR + 1);
  const title = await clinicName(tx);
  for (const [ahead, { id, status, startsAt, patient }] of near.entries()) {
    if (status === 'with_doctor' || startsAt > addMinutes(time, NEAR_MINUTES)) continue;
    const before = ahead === 0 ? 'You are next.' : ahead === 1 ? '1 person is before you.' : `${ahead} people are before you.`;
    await notifications.insertForPatient(tx, patient.id, { confirmedOnly: false }, {
      kind: 'turn_near',
      title,
      body: `Your turn is near. ${before}`,
      link: `/my/visits/${id}`,
      sourceId: id,
      dedupeKey: `turn_near:${id}:${startsAt}`,
      delaySeconds: 0,
      usefulMinutes: NEAR_USEFUL_MINUTES,
    });
  }
}

/** Something a patient did in the app that the front desk should know. */
export const queueRequestNews = (tx: Queryable, visitId: string) =>
  queueDeskNews(tx, 'New booking request', 'visit_requested', 'Someone asked for a visit in the app.', visitId);

export const queueCancelledNews = (tx: Queryable, visitId: string) =>
  queueDeskNews(tx, 'Visit cancelled', 'visit_cancelled', 'A patient cancelled a visit in the app.', visitId);

function queueDeskNews(tx: Queryable, title: string, kind: string, body: string, visitId: string): Promise<void> {
  return notifications.insertForDesk(tx, {
    kind,
    title,
    body,
    link: `/appointments/${visitId}`,
    sourceId: visitId,
    dedupeKey: null,
    delaySeconds: 0,
    usefulMinutes: DAY_MINUTES,
  });
}

export const queuePaymentNews = (tx: Queryable, patientId: string, paymentId: string, amount: number) =>
  notifications.insertForDesk(tx, {
    kind: 'payment_online',
    title: 'Online payment received',
    body: `A patient paid ${formatMoney(amount)} in the app.`,
    link: `/patients/${patientId}/money`,
    sourceId: paymentId,
    dedupeKey: null,
    delaySeconds: 0,
    usefulMinutes: DAY_MINUTES,
  });

async function clinicName(tx: Queryable): Promise<string> {
  const { rows } = await tx.query<{ name: string }>('SELECT name FROM clinic_settings');
  return rows[0]!.name;
}
