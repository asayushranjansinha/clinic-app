// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import { Pencil, TriangleAlert } from 'lucide-react-native';
import { useState } from 'react';
import type { MedicalHistory } from '@/api/types';
import { Button } from '@/ui/button';
import { List, Row } from '@/ui/list';
import { Text } from '@/ui/text';
import { colors } from '@/ui/theme';
import { filledIn } from './describe';
import { Findings } from './findings';
import { type HistoryChange, HistoryEditor } from './history-editor';

interface HistoryPageProps {
  history: MedicalHistory;
  /** Who filled it in and when. */
  savedLine: string | null;
  /** Said above the empty form. */
  intro: string;
  canEdit: boolean;
  isBusy: boolean;
  error: unknown;
  onSave: (change: HistoryChange, onSaved: () => void) => void;
}

/** A patient's medical history to read, and the form to fill it in. The same for doctors and patients. */
export function HistoryPage({ history, savedLine, intro, canEdit, isBusy, error, onSave }: HistoryPageProps) {
  const [isEditing, setIsEditing] = useState(false);
  const { fields, answers, allergies } = history;
  const save = (change: HistoryChange) => onSave(change, () => setIsEditing(false));

  if (canEdit && (isEditing || !answers)) {
    return (
      <>
        {!answers && <Text color={colors.muted}>{intro}</Text>}
        <HistoryEditor
          history={history}
          isBusy={isBusy}
          error={error}
          onSave={save}
          {...(answers && { onCancel: () => setIsEditing(false) })}
        />
      </>
    );
  }
  // Every question is listed, because "not answered" must not pass for "no".
  const filled = new Map(filledIn({ fields, answers: answers ?? {}, readings: [] }).map(({ key, value }) => [key, value]));
  return (
    <>
      <Text color={colors.muted}>{savedLine ?? 'Not filled in yet.'}</Text>
      <List>
        <Row
          icon={TriangleAlert}
          tone={allergies.length ? 'danger' : 'normal'}
          title={allergies.length ? `Allergic to ${allergies.join(', ')}` : 'No allergies recorded'}
        />
      </List>
      {answers && (
        <Findings findings={fields.map(({ key, label }) => ({ key, label, value: filled.get(key) ?? null }))} />
      )}
      {canEdit && <Button label="Change answers" kind="soft" icon={Pencil} onPress={() => setIsEditing(true)} />}
    </>
  );
}
