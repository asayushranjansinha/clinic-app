// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import { formatDuration, uuidv7 } from '@clinic/shared';
import { clinicNow } from '../../db/clinic-time.ts';
import type { Queryable } from '../../db/pool.ts';
import * as messages from './messages.repository.ts';
import type { Recipient } from './messages.repository.ts';
import { type MessageKind, render } from './templates.ts';

/** Reminders go out on the day before, at hours when a message disturbs nobody. */
const REMIND = { from: '10:00', until: '20:00', notAfter: '21:00' };

/** Time to correct a wrong tap before patients hear about it. */
const NEWS_WAIT_SECONDS = 30;

/** Queues a reminder for each of tomorrow's visits, once. Safe to call as often as you like. */
export async function queueReminders(db: Queryable): Promise<number> {
  const { time } = await clinicNow(db);
  if (time < REMIND.from || time >= REMIND.until) return 0;
  let queued = 0;
  for (const to of await messages.listToRemind(db)) {
    const dedupeKey = `visit_reminder:${to.appointmentId}:${to.startsAt.toISOString()}`;
    if (await queue(db, 'visit_reminder', to, aboutVisit(to), { dedupeKey, notAfter: REMIND.notAfter })) queued += 1;
  }
  return queued;
}

/**
 * Tells a patient what the clinic did with their visit. Replaces anything about it still waiting to go out.
 * Changes patients make themselves need no message: the app has just shown them the result.
 */
export async function queueVisitNews(
  tx: Queryable,
  kind: 'visit_booked' | 'visit_moved' | 'visit_cancelled',
  appointmentId: string,
  sentBy: string,
): Promise<void> {
  await messages.skipVisitNews(tx, appointmentId);
  const to = await messages.findRecipient(tx, appointmentId);
  if (to) await queue(tx, kind, to, aboutVisit(to), { delaySeconds: NEWS_WAIT_SECONDS, sentBy });
}

/** What a doctor's delay was, and what it is now. Zero minutes means on time. */
export interface DelayNews {
  doctorId: string;
  day: string;
  /** The end of the session it is about. */
  until: string;
  minutes: number;
  sentBy: string;
}

/** Tells patients who are still on their way. Someone never told of a delay hears nothing when it ends. */
export async function queueDelayNews(tx: Queryable, { minutes, sentBy, ...session }: DelayNews): Promise<void> {
  await messages.skipDelayNews(tx, session.doctorId, session.day);
  const expected = await messages.listExpected(tx, session);
  const options = { delaySeconds: NEWS_WAIT_SECONDS, sentBy };
  if (minutes > 0) {
    for (const to of expected) {
      const params = [to.patientName, to.doctorName, to.clinicName, formatDuration(minutes), readablePhone(to.clinicPhone)];
      await queue(tx, 'doctor_late', to, params, options);
    }
    return;
  }
  const toldLate = new Set(await messages.listToldLate(tx, expected.map(({ appointmentId }) => appointmentId)));
  for (const to of expected.filter(({ appointmentId }) => toldLate.has(appointmentId))) {
    const params = [to.patientName, to.doctorName, to.clinicName, readablePhone(to.clinicPhone)];
    await queue(tx, 'doctor_on_time', to, params, options);
  }
}

function queue(
  db: Queryable,
  kind: MessageKind,
  recipient: Recipient,
  params: string[],
  options: { dedupeKey?: string; notAfter?: string; delaySeconds?: number; sentBy?: string },
): Promise<boolean> {
  const { dedupeKey = null, notAfter = null, delaySeconds = 0, sentBy = null } = options;
  // WhatsApp refuses line breaks and long runs of spaces inside a parameter.
  const clean = params.map((value) => value.replace(/\s+/g, ' ').trim());
  const body = render(kind, clean);
  return messages.insertMessage(db, {
    id: uuidv7(),
    kind,
    recipient,
    params: clean,
    body,
    dedupeKey,
    delaySeconds,
    notAfter,
    sentBy,
  });
}

/** What every message about a single visit says, in the order its template has the gaps. */
function aboutVisit(to: Recipient): string[] {
  return [to.patientName, to.clinicName, to.doctorName, visitTime(to), readablePhone(to.clinicPhone)];
}

/** A token has no time of its own, only a place in a session. */
function visitTime({ day, time, tokenNo }: Recipient): string {
  return tokenNo === null ? `${day} at ${time}` : `${day}, token ${tokenNo}, from ${time}`;
}

/** "+919800000000" as "+91 98000 00000". */
function readablePhone(phone: string): string {
  return phone.replace(/^\+91(\d{5})(\d{5})$/, '+91 $1 $2');
}
