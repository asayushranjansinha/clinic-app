// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import { FILE_KINDS, type FileKind } from '@clinic/shared';
import { Choice } from '@/ui/choice';
import { Field } from '@/ui/field';

export interface FileDraft {
  kind: FileKind;
  title: string;
}

const KINDS = (Object.keys(FILE_KINDS) as FileKind[]).map((value) => ({ value, label: FILE_KINDS[value] }));

interface FileFieldsProps {
  draft: FileDraft;
  onChange: (draft: FileDraft) => void;
}

export function FileFields({ draft, onChange }: FileFieldsProps) {
  return (
    <>
      <Choice
        label="What is it?"
        options={KINDS}
        selected={[draft.kind]}
        onToggle={(kind) => onChange({ ...draft, kind })}
      />
      <Field
        label="Name"
        hint="Such as Blood test or Left knee. You can leave it empty."
        autoCapitalize="sentences"
        maxLength={120}
        value={draft.title}
        onChangeText={(title) => onChange({ ...draft, title })}
      />
    </>
  );
}
