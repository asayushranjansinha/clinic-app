// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import { addDays, uuidv7 } from '@clinic/shared';
import { useState } from 'react';
import { useOperation } from '@/api/queries';
import type { FollowUpAction } from '@/api/types';
import { Button } from '@/ui/button';
import { Choice } from '@/ui/choice';
import { ErrorNote } from '@/ui/feedback';
import { Field } from '@/ui/field';
import { DayField } from '@/ui/moment-field';

const OPTIONS: readonly { value: FollowUpAction; label: string }[] = [
  { value: 'called', label: 'Called' },
  { value: 'messaged', label: 'Messaged' },
  { value: 'snoozed', label: 'Remind me later' },
  { value: 'not_returning', label: 'Not coming back' },
];
const USUAL_REMINDER_DAYS = 7;
const LONGEST_REMINDER_DAYS = 366;

interface FollowUpFormProps {
  patientId: string;
  today: string;
  action: FollowUpAction | null;
  onChoose: (action: FollowUpAction | null) => void;
}

/** Writes down how it went, so nobody calls the same patient twice. */
export function FollowUpForm({ patientId, today, action, onChoose }: FollowUpFormProps) {
  const [id, setId] = useState(() => uuidv7());
  const [note, setNote] = useState('');
  const [remindOn, setRemindOn] = useState(addDays(today, USUAL_REMINDER_DAYS));
  const record = useOperation('record_follow_up');
  const save = () =>
    record.mutate(
      { id, patientId, action, note: note.trim() || null, snoozeUntil: action === 'snoozed' ? remindOn : null },
      {
        onSuccess: () => {
          setId(uuidv7());
          setNote('');
          onChoose(null);
        },
      },
    );
  return (
    <>
      <Choice label="How did it go?" options={OPTIONS} selected={action ? [action] : []} onToggle={onChoose} />
      {action === 'snoozed' && (
        <DayField
          label="Remind me on"
          value={remindOn}
          earliest={addDays(today, 1)}
          latest={addDays(today, LONGEST_REMINDER_DAYS)}
          onChange={setRemindOn}
        />
      )}
      {action && (
        <Field
          label="Note"
          hint="Optional. Only the clinic sees it."
          autoCapitalize="sentences"
          maxLength={300}
          value={note}
          onChangeText={setNote}
        />
      )}
      <ErrorNote error={record.error} />
      <Button label="Save" busy={record.isPending} disabled={!action} onPress={save} />
    </>
  );
}
