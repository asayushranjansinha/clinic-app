// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import type { Medicine } from '@clinic/shared';

/** A medicine while it is being typed. */
export type MedicineDraft = Omit<Medicine, 'days' | 'note'> & { days: string; note: string };

export const EMPTY_MEDICINE: MedicineDraft = { name: '', dose: '', times: [], food: 'after', days: '', note: '' };

export const draftOf = (medicine: Medicine): MedicineDraft => ({
  ...medicine,
  days: medicine.days === null ? '' : String(medicine.days),
  note: medicine.note ?? '',
});

const MAX_DAYS = 365;

/** Null for no limit, and undefined when it is not a number of days. */
export function daysOf(text: string): number | null | undefined {
  if (text.trim() === '') return null;
  const days = Number(text);
  return /^\d+$/.test(text.trim()) && days >= 1 && days <= MAX_DAYS ? days : undefined;
}

/** The medicine to save, or null while something is missing or wrong. */
export function medicineOf({ name, dose, times, food, days, note }: MedicineDraft): Medicine | null {
  const length = daysOf(days);
  const words = { name: name.trim(), dose: dose.trim(), note: note.trim() || null };
  const isComplete = words.name && words.dose && (times.length > 0 || words.note) && length !== undefined;
  return isComplete ? { ...words, times, food, days: length } : null;
}
