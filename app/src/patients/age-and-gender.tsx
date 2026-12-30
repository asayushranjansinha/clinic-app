// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import type { Gender } from '@/api/types';
import { Choice } from '@/ui/choice';
import { Field } from '@/ui/field';
import { birthYearFrom, GENDERS } from './describe';

const OLDEST = 120;

/** The birth year of a typed age. Null when it was left empty, undefined when it makes no sense. */
export function birthYearOf(typed: string): number | null | undefined {
  if (!typed.trim()) return null;
  const age = Number(typed);
  return Number.isInteger(age) && age >= 0 && age <= OLDEST ? birthYearFrom(age) : undefined;
}

interface AgeAndGenderProps {
  age: string;
  gender: Gender | null;
  onChange: (changes: { age: string } | { gender: Gender | null }) => void;
}

export function AgeAndGender({ age, gender, onChange }: AgeAndGenderProps) {
  return (
    <>
      <Field
        label="Age in years"
        hint="0 for a baby under one."
        keyboardType="number-pad"
        maxLength={3}
        value={age}
        onChangeText={(typed) => onChange({ age: typed })}
      />
      <Choice
        label="Gender"
        options={GENDERS}
        selected={gender ? [gender] : []}
        onToggle={(chosen) => onChange({ gender: gender === chosen ? null : chosen })}
      />
    </>
  );
}
