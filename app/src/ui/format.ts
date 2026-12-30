// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

const moment = new Intl.DateTimeFormat('en-IN', {
  day: 'numeric',
  month: 'short',
  hour: 'numeric',
  minute: '2-digit',
  hour12: true,
});

/** For example "31 Dec at 4:05 PM". */
export function formatMoment(iso: string): string {
  return moment.format(new Date(iso));
}

const day = new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'long', year: 'numeric' });

/** For example "31 December 2026". */
export function formatDay(iso: string): string {
  return day.format(new Date(iso));
}

// Plain dates have no timezone. Noon keeps them on the same day in any phone's own one.
const atNoon = (date: string) => new Date(`${date}T12:00:00`);
const dayAndMonth = new Intl.DateTimeFormat('en-IN', { weekday: 'short', day: 'numeric', month: 'short' });
const fullDate = new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });

const HALF_YEAR_MS = 183 * 24 * 60 * 60 * 1000;

/** "2026-12-31" gives "Thu, 31 Dec". The year takes the weekday's place when the date is far away. */
export function formatDate(date: string, today: string): string {
  const day = atNoon(date);
  const isNear = Math.abs(day.getTime() - atNoon(today).getTime()) < HALF_YEAR_MS;
  return (isNear ? dayAndMonth : fullDate).format(day);
}

/** "2026-12-31" gives "31 Dec 2026". */
export function formatFullDate(date: string): string {
  return fullDate.format(atNoon(date));
}
