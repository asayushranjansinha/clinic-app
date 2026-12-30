// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

/** Names of the specialties a clinic can offer. Their forms and services live in the database. */
export const SPECIALTIES: Readonly<Record<string, string>> = {
  general: 'General physician',
  dental: 'Dental',
  physiotherapy: 'Physiotherapy',
};

export function specialtyName(key: string): string {
  return SPECIALTIES[key] ?? key;
}
