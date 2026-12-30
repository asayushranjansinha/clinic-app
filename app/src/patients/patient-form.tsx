// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import { normalisePhone } from '@clinic/shared';
import type { ReactNode } from 'react';
import type { Gender, Patient, PatientDetails } from '@/api/types';
import { Choice } from '@/ui/choice';
import { Field } from '@/ui/field';
import { AgeAndGender, birthYearOf } from './age-and-gender';
import { ageFrom } from './describe';

/** What is typed in the form, before it becomes a patient's details. */
export interface PatientDraft {
  fullName: string;
  phone: string;
  age: string;
  gender: Gender | null;
  allergies: string;
  whatsappOk: boolean;
}

export const emptyDraft: PatientDraft = {
  fullName: '',
  phone: '',
  age: '',
  gender: null,
  allergies: '',
  whatsappOk: false,
};

export function draftOf(patient: Patient): PatientDraft {
  return {
    fullName: patient.fullName,
    phone: patient.phone?.replace(/^\+91/, '') ?? '',
    age: patient.birthYear === null ? '' : String(ageFrom(patient.birthYear)),
    gender: patient.gender,
    allergies: patient.allergies.join(', '),
    whatsappOk: patient.whatsappOk,
  };
}

/** The details to save, or null while something typed is missing or wrong. */
export function detailsOf(draft: PatientDraft): PatientDetails | null {
  const fullName = draft.fullName.trim();
  const phone = draft.phone.trim() ? normalisePhone(draft.phone) : null;
  const birthYear = birthYearOf(draft.age);
  if (!fullName || (draft.phone.trim() && !phone) || birthYear === undefined) return null;
  return {
    fullName,
    phone,
    birthYear,
    gender: draft.gender,
    allergies: [...new Set(draft.allergies.split(',').map((word) => word.trim()).filter(Boolean))],
    // Consent belongs to a number, so without one there is nothing to agree to.
    whatsappOk: phone !== null && draft.whatsappOk,
  };
}

const CONSENT = [
  { value: 'yes', label: 'Yes' },
  { value: 'no', label: 'No' },
] as const;

interface PatientFormProps {
  draft: PatientDraft;
  onChange: (draft: PatientDraft) => void;
  /** Shown right under the number, where it is seen while typing. */
  belowPhone?: ReactNode;
}

export function PatientForm({ draft, onChange, belowPhone }: PatientFormProps) {
  const set = (changes: Partial<PatientDraft>) => onChange({ ...draft, ...changes });
  return (
    <>
      <Field
        label="Full name"
        autoCapitalize="words"
        autoCorrect={false}
        maxLength={100}
        value={draft.fullName}
        onChangeText={(fullName) => set({ fullName })}
      />
      <Field
        label="Mobile number"
        prefix="+91"
        hint="A family can share one number. Leave it empty if they have none."
        keyboardType="phone-pad"
        value={draft.phone}
        onChangeText={(phone) => set({ phone })}
      />
      {belowPhone}
      <AgeAndGender age={draft.age} gender={draft.gender} onChange={set} />
      <Field
        label="Allergies"
        hint="Separate them with commas."
        autoCapitalize="sentences"
        value={draft.allergies}
        onChangeText={(allergies) => set({ allergies })}
      />
      {normalisePhone(draft.phone) && (
        <Choice
          label="Did they agree to WhatsApp messages?"
          options={CONSENT}
          selected={[draft.whatsappOk ? 'yes' : 'no']}
          onToggle={(answer) => set({ whatsappOk: answer === 'yes' })}
        />
      )}
    </>
  );
}
