// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import { type AppointmentStatus, formatTime, isOpen } from '@clinic/shared';
import { formatDate } from '@/ui/format';
import type { MyVisit } from './types';

const STATUS: Record<AppointmentStatus, string> = {
  requested: 'Not confirmed yet',
  booked: 'Booked',
  arrived: 'At the clinic',
  with_doctor: 'With the doctor',
  done: 'Done',
  no_show: 'Missed',
  cancelled: 'Cancelled',
};

/** Whether a visit is still going to happen, or is happening now. */
export const isComing = ({ status, date }: MyVisit, today: string) => isOpen(status) && date >= today;

/** Null for an old visit whose outcome the clinic never wrote down. */
export function describeMyStatus(visit: MyVisit, today: string): string | null {
  return isOpen(visit.status) && visit.date < today ? null : STATUS[visit.status];
}

/** For example "Today, 10:30 AM" or "Fri, 1 Jan, Token 5". */
export function describeWhen({ date, startsAt, tokenNo }: MyVisit, today: string): string {
  const place = tokenNo === null ? formatTime(startsAt) : `Token ${tokenNo}`;
  return `${date === today ? 'Today' : formatDate(date, today)}, ${place}`;
}

/** Splits visits into those to come, the soonest first, and the rest, the latest first. */
export function splitVisits(visits: readonly MyVisit[], today: string): { coming: MyVisit[]; earlier: MyVisit[] } {
  const coming = visits.filter((visit) => isComing(visit, today)).reverse();
  return { coming, earlier: visits.filter((visit) => !isComing(visit, today)) };
}
