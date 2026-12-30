// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import { RELATIONS, type Relation } from '@clinic/shared';
import type { Gender } from '@/api/types';
import { AgeAndGender, birthYearOf } from '@/patients/age-and-gender';
import { ageFrom } from '@/patients/describe';
import { Choice } from '@/ui/choice';
import { Field } from '@/ui/field';
import type { Person } from './types';

/** What is typed about a person, before it is saved. */
export interface PersonDraft {
  relation: Relation | null;
  fullName: string;
  age: string;
  gender: Gender | null;
  whatsappOk: boolean;
}

export const draftOf = (person: Person): PersonDraft => ({
  relation: person.relation,
  fullName: person.fullName,
  age: person.birthYear === null ? '' : String(ageFrom(person.birthYear)),
  gender: person.gender,
  whatsappOk: person.whatsappOk,
});

/** What to save, or null while something is missing or wrong. */
export function personOf({ relation, age, gender, whatsappOk, ...draft }: PersonDraft) {
  const fullName = draft.fullName.trim();
  const birthYear = birthYearOf(age);
  if (!relation || !fullName || birthYear === undefined) return null;
  return { relation, details: { fullName, birthYear, gender, whatsappOk } };
}

const YES_NO = [
  { value: 'yes', label: 'Yes' },
  { value: 'no', label: 'No' },
] as const;

interface PersonFormProps {
  draft: PersonDraft;
  onChange: (draft: PersonDraft) => void;
  /** Whether "Me" is still free to choose. */
  canBeSelf: boolean;
  /** After the clinic confirmed someone, only staff change their name and age. */
  confirmed?: boolean;
}

export function PersonForm({ draft, onChange, canBeSelf, confirmed = false }: PersonFormProps) {
  const set = (changes: Partial<PersonDraft>) => onChange({ ...draft, ...changes });
  const relations = (Object.keys(RELATIONS) as Relation[]).filter((relation) => relation !== 'self' || canBeSelf);
  return (
    <>
      <Choice
        label="Who is it?"
        options={relations.map((relation) => ({ value: relation, label: RELATIONS[relation] }))}
        selected={draft.relation ? [draft.relation] : []}
        onToggle={(relation) => set({ relation })}
      />
      {!confirmed && (
        <>
          <Field
            label="Full name"
            autoCapitalize="words"
            autoCorrect={false}
            maxLength={100}
            value={draft.fullName}
            onChangeText={(fullName) => set({ fullName })}
          />
          <AgeAndGender age={draft.age} gender={draft.gender} onChange={set} />
        </>
      )}
      <Choice
        label="Can the clinic send you WhatsApp messages about visits?"
        options={YES_NO}
        selected={[draft.whatsappOk ? 'yes' : 'no']}
        onToggle={(answer) => set({ whatsappOk: answer === 'yes' })}
      />
    </>
  );
}
