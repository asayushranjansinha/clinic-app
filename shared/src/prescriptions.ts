// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

export type MedicineTime = 'morning' | 'noon' | 'evening' | 'night' | 'as_needed';
export type MedicineFood = 'before' | 'after' | 'any';

/** One line of a prescription. */
export interface Medicine {
  name: string;
  /** How much each time, such as "1 tablet" or "5 ml". */
  dose: string;
  /** Empty when the note says it, such as "once a week". */
  times: MedicineTime[];
  food: MedicineFood;
  days: number | null;
  note: string | null;
}

export interface Prescription {
  id: string;
  visitId: string;
  doctor: { id: string; name: string; specialty: string | null; registrationNo: string | null };
  issuedOn: string;
  /** Empty when the doctor took the prescription back. */
  items: Medicine[];
  advice: string | null;
}

/** In the order of the day, which is also the order they are printed in. */
export const MEDICINE_TIMES: Readonly<Record<MedicineTime, string>> = {
  morning: 'Morning',
  noon: 'Noon',
  evening: 'Evening',
  night: 'Night',
  as_needed: 'When needed',
};

export const MEDICINE_FOOD: Readonly<Record<MedicineFood, string>> = {
  before: 'Before food',
  after: 'After food',
  any: 'Any time',
};

/** For example "Morning and night". */
export function describeTimes(times: readonly MedicineTime[]): string {
  const names = (Object.keys(MEDICINE_TIMES) as MedicineTime[])
    .filter((time) => times.includes(time))
    .map((time, index) => (index === 0 ? MEDICINE_TIMES[time] : MEDICINE_TIMES[time].toLowerCase()));
  const last = names.pop() ?? '';
  return names.length > 0 ? `${names.join(', ')} and ${last}` : last;
}

export const describeDays = (days: number): string => (days === 1 ? '1 day' : `${days} days`);

/** How to take a medicine, on one line. */
export function describeMedicine({ dose, times, food, days, note }: Medicine): string {
  return [
    dose,
    describeTimes(times).toLowerCase(),
    food === 'any' ? '' : MEDICINE_FOOD[food].toLowerCase(),
    days === null ? '' : `for ${describeDays(days)}`,
    note ?? '',
  ]
    .filter(Boolean)
    .join(', ');
}
