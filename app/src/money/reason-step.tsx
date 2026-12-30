// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import { useState } from 'react';
import { Button } from '@/ui/button';
import { ErrorNote } from '@/ui/feedback';
import { Field } from '@/ui/field';

interface ReasonStepProps {
  /** The button that begins it, such as "Cancel this bill". */
  label: string;
  hint: string;
  busy: boolean;
  error: unknown;
  onConfirm: (reason: string) => void;
}

/** Something that cannot be undone. It asks for a reason first, which the owner's records keep. */
export function ReasonStep({ label, hint, busy, error, onConfirm }: ReasonStepProps) {
  const [reason, setReason] = useState<string | null>(null);
  if (reason === null) return <Button label={label} kind="danger" onPress={() => setReason('')} />;
  return (
    <>
      <Field label="Why?" hint={hint} autoFocus autoCapitalize="sentences" maxLength={300} value={reason} onChangeText={setReason} />
      <ErrorNote error={error} />
      <Button label={label} kind="danger" busy={busy} disabled={!reason.trim()} onPress={() => onConfirm(reason)} />
      <Button label="Leave it as it is" kind="soft" disabled={busy} onPress={() => setReason(null)} />
    </>
  );
}
