// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

/** Turns what people type ("098765 43210", "+91 98765-43210") into +919876543210, or null. */
export function normalisePhone(input: string): string | null {
  const digits = input.replace(/[\s\-().]/g, '');
  const match = /^(?:\+?91|0)?([6-9]\d{9})$/.exec(digits);
  return match ? `+91${match[1]}` : null;
}

/** +919876543210 becomes "98765 43210". */
export function formatPhone(phone: string): string {
  const local = phone.replace(/^\+91/, '');
  return `${local.slice(0, 5)} ${local.slice(5)}`;
}
