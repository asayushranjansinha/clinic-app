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
