// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

/** Doctors either see people at fixed times, or in the order of their token numbers. */
export type BookingMode = 'time' | 'token';

/** One stretch of work on one day of the week. Times are the clinic's, as "HH:MM". */
export interface DoctorHours {
  id: string;
  version: number;
  /** 0 is Sunday. */
  weekday: number;
  opensAt: string;
  closesAt: string;
  bookingMode: BookingMode;
  slotMinutes: number;
  maxTokens: number | null;
}

/** Days away, both included. With times, a part of one day. */
export interface TimeOff {
  id: string;
  firstDay: string;
  lastDay: string;
  fromTime: string | null;
  toTime: string | null;
  reason: string | null;
}

/** The same hours on several days, which people think of and change as one. */
export type HoursGroup = Omit<DoctorHours, 'id' | 'version' | 'weekday'> & { days: DoctorHours[] };

/** Weekdays in the order people list them, from Monday. */
export const WEEKDAYS: readonly { weekday: number; short: string }[] = [
  { weekday: 1, short: 'Mon' },
  { weekday: 2, short: 'Tue' },
  { weekday: 3, short: 'Wed' },
  { weekday: 4, short: 'Thu' },
  { weekday: 5, short: 'Fri' },
  { weekday: 6, short: 'Sat' },
  { weekday: 0, short: 'Sun' },
];

const position = (weekday: number) => WEEKDAYS.findIndex((day) => day.weekday === weekday);

/** Puts days with identical hours together, ordered by first day and then by time. */
export function groupHours(hours: readonly DoctorHours[]): HoursGroup[] {
  const groups = new Map<string, HoursGroup>();
  const ordered = [...hours].sort(
    (a, b) => position(a.weekday) - position(b.weekday) || a.opensAt.localeCompare(b.opensAt),
  );
  for (const day of ordered) {
    const { opensAt, closesAt, bookingMode, slotMinutes, maxTokens } = day;
    const key = [opensAt, closesAt, bookingMode, slotMinutes, maxTokens].join();
    const group = groups.get(key);
    if (group) group.days.push(day);
    else groups.set(key, { opensAt, closesAt, bookingMode, slotMinutes, maxTokens, days: [day] });
  }
  return [...groups.values()];
}

/** For example "Mon to Wed, Fri". A pair is listed, because "Mon to Tue" reads oddly. */
export function describeWeekdays(weekdays: readonly number[]): string {
  if (weekdays.length === WEEKDAYS.length) return 'Every day';
  const runs: number[][] = [];
  for (const at of weekdays.map(position).sort((a, b) => a - b)) {
    const run = runs.at(-1);
    if (run && run.at(-1) === at - 1) run.push(at);
    else runs.push([at]);
  }
  const name = (at: number) => WEEKDAYS[at]!.short;
  return runs
    .flatMap((run) => (run.length > 2 ? `${name(run[0]!)} to ${name(run.at(-1)!)}` : run.map(name)))
    .join(', ');
}

/** "17:30" gives "5:30 PM" and "17:00" gives "5 PM". */
export function formatTime(time: string): string {
  const [hours = 0, minutes = 0] = time.split(':').map(Number);
  const past = minutes ? `:${String(minutes).padStart(2, '0')}` : '';
  return `${hours % 12 || 12}${past} ${hours < 12 ? 'AM' : 'PM'}`;
}

/** 45 gives "45 minutes" and 90 gives "1 hour 30 minutes". */
export function formatDuration(minutes: number): string {
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return [hours > 0 && `${hours} ${hours === 1 ? 'hour' : 'hours'}`, (rest > 0 || hours === 0) && `${rest} minutes`]
    .filter(Boolean)
    .join(' ');
}

/** Minutes from one "HH:MM" to another on the same day. */
export function minutesBetween(from: string, to: string): number {
  const minutes = (time: string) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5));
  return minutes(to) - minutes(from);
}

/** The hours a doctor works on a date ("YYYY-MM-DD"), without any that fall entirely in time off. */
export function hoursOn(
  { hours, timeOff }: { hours: readonly DoctorHours[]; timeOff: readonly TimeOff[] },
  date: string,
): DoctorHours[] {
  const offToday = timeOff.filter((off) => off.firstDay <= date && date <= off.lastDay);
  const isAway = (day: DoctorHours) =>
    offToday.some(({ fromTime, toTime }) => !fromTime || !toTime || (fromTime <= day.opensAt && day.closesAt <= toTime));
  const weekday = new Date(`${date}T00:00:00Z`).getUTCDay();
  return hours
    .filter((day) => day.weekday === weekday && !isAway(day))
    .sort((a, b) => a.opensAt.localeCompare(b.opensAt));
}

/** Moves a "YYYY-MM-DD" date by whole days. */
export function addDays(date: string, days: number): string {
  const moved = new Date(`${date}T00:00:00Z`);
  moved.setUTCDate(moved.getUTCDate() + days);
  return moved.toISOString().slice(0, 10);
}
