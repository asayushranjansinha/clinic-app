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
