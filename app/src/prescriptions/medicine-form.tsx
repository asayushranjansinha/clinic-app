// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import { MEDICINE_FOOD, MEDICINE_TIMES, type Medicine, type MedicineFood, type MedicineTime } from '@clinic/shared';
import { Button } from '@/ui/button';
import { Choice } from '@/ui/choice';
import { Field } from '@/ui/field';
import { daysOf, draftOf, type MedicineDraft, medicineOf } from './medicine-draft';

const toOptions = <T extends string>(names: Readonly<Record<T, string>>) =>
  (Object.keys(names) as T[]).map((value) => ({ value, label: names[value] }));
const TIMES = toOptions<MedicineTime>(MEDICINE_TIMES);
const FOOD = toOptions<MedicineFood>(MEDICINE_FOOD);

const MAX_SUGGESTIONS = 6;

interface MedicineFormProps {
  draft: MedicineDraft;
  isNew: boolean;
  /** What this doctor prescribes, the most used first. */
  usual: readonly Medicine[];
  onChange: (draft: MedicineDraft) => void;
  onSave: (medicine: Medicine) => void;
  onRemove: () => void;
  onCancel: () => void;
}

/** One medicine: what it is and how to take it. */
export function MedicineForm({ draft, isNew, usual, onChange, onSave, onRemove, onCancel }: MedicineFormProps) {
  const { name, dose, times, food, days, note } = draft;
  const change = (changes: Partial<MedicineDraft>) => onChange({ ...draft, ...changes });
  const medicine = medicineOf(draft);
  const typed = name.trim().toLowerCase();
  const matches = usual.filter((one) => one.name.toLowerCase().includes(typed));
  // Once a name is chosen there is nothing left to suggest.
  const suggestions = matches.some((one) => one.name.toLowerCase() === typed) ? [] : matches.slice(0, MAX_SUGGESTIONS);
  const toggleTime = (time: MedicineTime) =>
    change({ times: times.includes(time) ? times.filter((one) => one !== time) : [...times, time] });

  return (
    <>
      <Field
        label="Medicine"
        hint="Name and strength, such as Paracetamol 500 mg."
        autoCapitalize="words"
        autoCorrect={false}
        maxLength={120}
        value={name}
        onChangeText={(text) => change({ name: text })}
      />
      {suggestions.length > 0 && (
        <Choice
          label="You often prescribe"
          options={suggestions.map((one) => ({ value: one.name, label: one.name }))}
          selected={[]}
          onToggle={(chosen) => onChange(draftOf(suggestions.find((one) => one.name === chosen)!))}
        />
      )}
      <Field
        label="How much each time"
        hint="Such as 1 tablet or 5 ml."
        maxLength={60}
        value={dose}
        onChangeText={(text) => change({ dose: text })}
      />
      <Choice multiple label="When to take it" options={TIMES} selected={times} onToggle={toggleTime} />
      <Choice label="With food" options={FOOD} selected={[food]} onToggle={(choice) => change({ food: choice })} />
      <Field
        label="For how many days"
        hint="Leave it empty if there is no end day."
        keyboardType="number-pad"
        maxLength={3}
        value={days}
        onChangeText={(text) => change({ days: text })}
        {...(daysOf(days) === undefined && { problem: 'Please enter 1 to 365 days.' })}
      />
      <Field
        label="Note"
        hint={times.length > 0 ? 'Anything else the patient should know.' : 'Choose a time above, or write when to take it.'}
        autoCapitalize="sentences"
        maxLength={200}
        value={note}
        onChangeText={(text) => change({ note: text })}
      />
      <Button
        label={isNew ? 'Add medicine' : 'Save medicine'}
        disabled={!medicine}
        onPress={() => medicine && onSave(medicine)}
      />
      {isNew ? (
        <Button label="Cancel" kind="soft" onPress={onCancel} />
      ) : (
        <Button label="Remove medicine" kind="danger" onPress={onRemove} />
      )}
    </>
  );
}
