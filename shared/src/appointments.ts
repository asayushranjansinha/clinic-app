// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import type { DoctorHours, TimeOff } from './schedule.ts';

export type AppointmentStatus =
  | 'requested'
  | 'booked'
  | 'arrived'
  | 'with_doctor'
  | 'done'
  | 'no_show'
  | 'cancelled';

/** What may follow each status. Steps back are allowed, because people tap the wrong thing. */
const NEXT: Record<AppointmentStatus, readonly AppointmentStatus[]> = {
  requested: ['booked', 'cancelled'],
  booked: ['arrived', 'no_show', 'cancelled'],
  // "done" straight from here is for a doctor who forgot to call the patient in.
  arrived: ['with_doctor', 'done', 'booked', 'cancelled'],
  with_doctor: ['done', 'arrived'],
  done: ['with_doctor'],
  no_show: ['arrived', 'booked'],
  cancelled: [],
};

interface Progress {
  status: AppointmentStatus;
  /** The day of the visit, as "YYYY-MM-DD". */
  date: string;
  walkIn: boolean;
}

export function nextStatuses({ status, date, walkIn }: Progress, today: string): AppointmentStatus[] {
  return NEXT[status].filter((next) => {
    // Nobody can arrive for, or miss, a visit whose day has not come.
    if (date > today) return next === 'booked' || next === 'cancelled';
    // Someone who walked in was never expected, so they cannot go back to being so.
    return !(walkIn && next === 'booked');
  });
}

/** Whether the visit is still going to happen, or is happening now. */
export const isOpen = (status: AppointmentStatus) =>
  status === 'requested' || status === 'booked' || status === 'arrived' || status === 'with_doctor';

/** Only a visit still to come can move. A missed one stays as it is and a new one is booked. */
export const canMove = (status: AppointmentStatus) => status === 'requested' || status === 'booked';

/** How far ahead patients can book for themselves. */
export const BOOK_AHEAD_DAYS = 60;

interface Queued {
  urgent: boolean;
  date: string;
  startsAt: string;
  tokenNo: number | null;
}

/** The order patients are seen in: emergencies first, then by time, then by token. */
export function compareInQueue(a: Queued, b: Queued): number {
  return (
    Number(b.urgent) - Number(a.urgent) ||
    a.date.localeCompare(b.date) ||
    a.startsAt.localeCompare(b.startsAt) ||
    (a.tokenNo ?? 0) - (b.tokenNo ?? 0)
  );
}

export interface TimeSpan {
  from: string;
  to: string;
}

const toMinutes = (time: string) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5));
const toTime = (minutes: number) =>
  `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;

export const addMinutes = (time: string, minutes: number) => toTime(toMinutes(time) + minutes);

interface Day {
  date: string;
  timeOff: readonly TimeOff[];
  /** Times already given to someone. */
  taken: readonly TimeSpan[];
  /** Nothing before this time can be booked. Set for today only. */
  notBefore: string | null;
}

/** The times of a session that can still be booked, for doctors who use fixed times. */
export function freeTimes(session: DoctorHours, { date, timeOff, taken, notBefore }: Day): string[] {
  const away = timeOff
    .filter((off) => off.firstDay <= date && date <= off.lastDay)
    .map((off) => ({ from: off.fromTime ?? '00:00', to: off.toTime ?? '24:00' }));
  const blocked = [...taken, ...away];
  const times: string[] = [];
  const last = toMinutes(session.closesAt) - session.slotMinutes;
  for (let start = toMinutes(session.opensAt); start <= last; start += session.slotMinutes) {
    const from = toTime(start);
    const to = toTime(start + session.slotMinutes);
    const isFree = blocked.every((span) => to <= span.from || span.to <= from);
    if (isFree && (notBefore === null || from >= notBefore)) times.push(from);
  }
  return times;
}
