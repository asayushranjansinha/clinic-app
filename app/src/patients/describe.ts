// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import { formatPhone } from '@clinic/shared';
import type { Gender, Patient } from '@/api/types';

export const GENDERS: readonly { value: Gender; label: string }[] = [
  { value: 'female', label: 'Female' },
  { value: 'male', label: 'Male' },
  { value: 'other', label: 'Other' },
];

/** Clinics ask for an age; the birth year is what stays true. */
export const ageFrom = (birthYear: number) => new Date().getFullYear() - birthYear;
export const birthYearFrom = (age: number) => new Date().getFullYear() - age;

/** For example "42 years, female". Empty when neither is known. */
export function describePerson({ birthYear, gender }: Pick<Patient, 'birthYear' | 'gender'>): string {
  const age = birthYear === null ? null : ageFrom(birthYear);
  const years = age === null ? null : age < 1 ? 'Under 1 year' : age === 1 ? '1 year' : `${age} years`;
  const sex = GENDERS.find((option) => option.value === gender)?.label;
  return [years, years ? sex?.toLowerCase() : sex].filter(Boolean).join(', ');
}

/** The line under a name in a list. */
export function describeInList(patient: Patient): string {
  return [describePerson(patient), patient.phone && formatPhone(patient.phone)].filter(Boolean).join(' · ');
}
