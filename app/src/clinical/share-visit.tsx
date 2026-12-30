// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import { Eye, EyeOff } from 'lucide-react-native';
import { useOperation } from '@/api/queries';
import type { Visit } from '@/api/types';
import { Button } from '@/ui/button';
import { ErrorNote } from '@/ui/feedback';
import { Text } from '@/ui/text';
import { colors } from '@/ui/theme';

/** Lets the patient read the advice and readings of a visit. Nothing else is ever shown to them. */
export function ShareVisit({ visit: { id, shared, patientSummary, readings } }: { visit: Visit }) {
  const share = useOperation<{ id: string; shared: boolean }>('share_visit');
  const parts = [patientSummary && 'advice', readings.length > 0 && 'health readings'].filter(Boolean).join(' and ');
  if (!parts && !shared) return null;
  return (
    <>
      <Text color={colors.muted}>
        {shared ? `The patient can see the ${parts} in the app.` : `The patient cannot see the ${parts} yet.`}
      </Text>
      <Button
        label={shared ? 'Hide from the patient' : 'Let the patient see it'}
        kind={shared ? 'soft' : 'accent'}
        icon={shared ? EyeOff : Eye}
        busy={share.isPending}
        onPress={() => share.mutate({ id, shared: !shared })}
      />
      <ErrorNote error={share.error} />
    </>
  );
}
