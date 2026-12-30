// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import { describeWeekdays, formatTime, type HoursGroup, hoursOn, type TimeOff } from '@clinic/shared';
import type { Doctor } from '@/api/types';

const span = (from: string, to: string) => `${formatTime(from)} to ${formatTime(to)}`;

export const describeDays = ({ days }: HoursGroup) => describeWeekdays(days.map(({ weekday }) => weekday));

/** For example "10 AM to 1 PM, 15 minutes each". */
export function describeHours({ opensAt, closesAt, bookingMode, slotMinutes, maxTokens }: HoursGroup): string {
  return `${span(opensAt, closesAt)}, ${bookingMode === 'token' ? `${maxTokens} tokens` : `${slotMinutes} minutes each`}`;
}

const day = new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
const formatDate = (date: string) => day.format(new Date(`${date}T12:00:00`));

/** For example "5 Jan 2027 to 8 Jan 2027", or "5 Jan 2027, 9 AM to 11 AM". */
export function describeTimeOff({ firstDay, lastDay, fromTime, toTime }: TimeOff): string {
  if (fromTime && toTime) return `${formatDate(firstDay)}, ${span(fromTime, toTime)}`;
  return firstDay === lastDay ? formatDate(firstDay) : `${formatDate(firstDay)} to ${formatDate(lastDay)}`;
}

/** What to tell someone who asks whether the doctor is in today. */
export function describeToday(doctor: Doctor, today: string): { working: boolean; summary: string } {
  const sessions = hoursOn(doctor, today);
  if (sessions.length === 0) {
    const usual = hoursOn({ ...doctor, timeOff: [] }, today);
    const summary = usual.length ? 'Away today' : doctor.hours.length ? 'No hours today' : 'Hours not set yet';
    return { working: false, summary };
  }
  const away = doctor.timeOff
    .filter((off) => off.fromTime && off.toTime && off.firstDay === today)
    .map((off) => `away ${span(off.fromTime!, off.toTime!)}`);
  return { working: true, summary: [...sessions.map((s) => span(s.opensAt, s.closesAt)), ...away].join(', ') };
}
