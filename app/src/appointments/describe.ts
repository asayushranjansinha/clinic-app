// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import { type AppointmentStatus, formatTime } from '@clinic/shared';
import type { Appointment } from '@/api/types';

export const STATUS: Record<AppointmentStatus, string> = {
  requested: 'To confirm',
  booked: 'Booked',
  arrived: 'Waiting',
  with_doctor: 'With the doctor',
  done: 'Done',
  no_show: 'Missed',
  cancelled: 'Cancelled',
};

/** Where a visit is now, for people to read. */
export function describeStatus({ status, unconfirmed }: Appointment): string {
  return unconfirmed && status === 'booked' ? 'Not confirmed' : STATUS[status];
}

/** The usual next step, offered right in the list. */
export const USUAL_NEXT: Partial<Record<AppointmentStatus, AppointmentStatus>> = {
  requested: 'booked',
  booked: 'arrived',
  arrived: 'with_doctor',
  with_doctor: 'done',
};

/** What the button that leads to a status says, which depends on where the visit is now. */
export function describeStep(from: AppointmentStatus, to: AppointmentStatus): string {
  switch (to) {
    case 'requested':
    case 'booked':
      return from === 'requested' ? 'Confirm' : 'Not here yet';
    case 'arrived':
      return from === 'with_doctor' ? 'Back to waiting' : 'Arrived';
    case 'with_doctor':
      return from === 'done' ? 'Not finished yet' : 'Call in';
    case 'done':
      return 'Done';
    case 'no_show':
      return 'Did not come';
    case 'cancelled':
      return 'Cancel visit';
  }
}

/** For example "10:30 AM", "Token 5" or "Came at 11:05 AM". */
export function describePlace({ tokenNo, walkIn, startsAt, unconfirmed }: Appointment): string {
  if (unconfirmed === 'token') return 'Token not given yet';
  if (tokenNo !== null) return `Token ${tokenNo}`;
  return walkIn ? `Came at ${formatTime(startsAt)}` : formatTime(startsAt);
}
