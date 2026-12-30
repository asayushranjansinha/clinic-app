// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

const two = (value: number) => String(value).padStart(2, '0');

/** The date and time on the phone, for when the server's clock cannot be asked. */
export function phoneClock(at: number = Date.now()): { today: string; time: string } {
  const moment = new Date(at);
  return {
    today: `${moment.getFullYear()}-${two(moment.getMonth() + 1)}-${two(moment.getDate())}`,
    time: `${two(moment.getHours())}:${two(moment.getMinutes())}`,
  };
}
