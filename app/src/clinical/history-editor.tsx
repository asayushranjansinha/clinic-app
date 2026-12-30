// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import { type Answers } from '@clinic/shared';
import { useState } from 'react';
import type { MedicalHistory } from '@/api/types';
import { phoneClock } from '@/offline/phone-clock';
import { Button } from '@/ui/button';
import { ErrorNote } from '@/ui/feedback';
import { Field } from '@/ui/field';
import { useLeaveGuard } from '@/ui/use-leave-guard';
import { FormFields } from './form-fields';
import { type FormDraft, formContentOf, formDraftOf } from './visit-draft';

export interface HistoryChange {
  version: number;
  answers: Answers;
  newAllergies: string[];
}

interface HistoryEditorProps {
  history: MedicalHistory;
  isBusy: boolean;
  error: unknown;
  onSave: (change: HistoryChange) => void;
  /** Left out when there is nothing to go back to. */
  onCancel?: () => void;
}

/** Asks about a patient's health. Allergies can only be added here, so a warning never disappears by accident. */
export function HistoryEditor({ history, isBusy, error, onSave, onCancel }: HistoryEditorProps) {
  const { fields, allergies } = history;
  // The answers this form was filled from. Newer ones must be refused, not silently overwritten.
  const [version] = useState(history.version);
  const [start] = useState(() => formDraftOf({ answers: history.answers ?? {}, readings: [] }));
  const [draft, setDraft] = useState(start);
  const [typed, setTyped] = useState('');
  const hasChanges = typed.trim() !== '' || JSON.stringify(draft) !== JSON.stringify(start);
  useLeaveGuard(hasChanges);

  const answers = formContentOf(draft, fields)?.answers;
  const newAllergies = typed.split(',').map((name) => name.trim()).filter(Boolean);
  return (
    <>
      <FormFields
        fields={fields}
        draft={draft}
        today={phoneClock().today}
        onChange={(changes: Partial<FormDraft>) => setDraft((current) => ({ ...current, ...changes }))}
      />
      <Field
        label={allergies.length > 0 ? 'Other allergies' : 'Allergies'}
        hint={
          allergies.length > 0
            ? `Already listed: ${allergies.join(', ')}. Separate new ones with commas.`
            : 'To medicines, food or anything else. Separate them with commas.'
        }
        autoCapitalize="sentences"
        value={typed}
        onChangeText={setTyped}
      />
      <ErrorNote error={error} />
      <Button
        label="Save"
        busy={isBusy}
        disabled={!answers || !hasChanges}
        onPress={() => answers && onSave({ version, answers, newAllergies })}
      />
      {onCancel && <Button label="Cancel" kind="quiet" disabled={isBusy} onPress={onCancel} />}
    </>
  );
}
