// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import type { Treatment } from '@/api/types';
import { Choice } from '@/ui/choice';
import { Field } from '@/ui/field';
import { describeProgress, nameTreatment } from './describe';

interface WorkPickerProps {
  /** Treatments going on, and any already part of this visit. */
  treatments: readonly Treatment[];
  /** What was done, by treatment id. */
  work: Record<string, string>;
  onChange: (work: Record<string, string>) => void;
}

/** Marks which treatments moved forward in this visit. */
export function WorkPicker({ treatments, work, onChange }: WorkPickerProps) {
  const toggle = (id: string) => {
    const { [id]: current, ...others } = work;
    onChange(current === undefined ? { ...others, [id]: '' } : others);
  };
  return (
    <>
      <Choice
        multiple
        label="Which treatments did you work on?"
        options={treatments.map((treatment) => ({ value: treatment.id, label: nameTreatment(treatment) }))}
        selected={Object.keys(work)}
        onToggle={toggle}
      />
      {treatments
        .filter(({ id }) => work[id] !== undefined)
        .map((treatment) => (
          <Field
            key={treatment.id}
            label={`What was done: ${nameTreatment(treatment)}`}
            hint={`Optional. ${describeProgress(treatment)} so far.`}
            autoCapitalize="sentences"
            maxLength={1000}
            value={work[treatment.id] ?? ''}
            onChangeText={(text) => onChange({ ...work, [treatment.id]: text })}
          />
        ))}
    </>
  );
}
