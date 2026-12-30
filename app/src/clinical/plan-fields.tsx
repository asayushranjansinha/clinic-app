// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import { Field } from '@/ui/field';

export interface PlanDraft {
  sessions: string;
  gapDays: string;
}

/** The plan to save, or null while something typed is wrong. */
export function planOf({ sessions, gapDays }: PlanDraft): { sessionsPlanned: number; gapDays: number | null } | null {
  const planned = wholeNumber(sessions, 100);
  const gap = gapDays.trim() === '' ? null : wholeNumber(gapDays, 365);
  return planned === null || (gapDays.trim() !== '' && gap === null) ? null : { sessionsPlanned: planned, gapDays: gap };
}

function wholeNumber(text: string, max: number): number | null {
  const value = Number(text);
  return /^\d+$/.test(text.trim()) && value >= 1 && value <= max ? value : null;
}

export function PlanFields({ draft, onChange }: { draft: PlanDraft; onChange: (draft: PlanDraft) => void }) {
  return (
    <>
      <Field
        label="How many visits will it take?"
        keyboardType="number-pad"
        maxLength={3}
        value={draft.sessions}
        onChangeText={(sessions) => onChange({ ...draft, sessions })}
      />
      <Field
        label="Days between visits"
        hint="Leave it empty if it varies."
        keyboardType="number-pad"
        maxLength={3}
        value={draft.gapDays}
        onChangeText={(gapDays) => onChange({ ...draft, gapDays })}
      />
    </>
  );
}
