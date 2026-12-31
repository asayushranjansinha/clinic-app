// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import { formatDuration, hoursOn } from '@clinic/shared';
import { useOperation } from '@/api/queries';
import type { Doctor } from '@/api/types';
import { Choice } from '@/ui/choice';
import { ErrorNote } from '@/ui/feedback';
import { Text } from '@/ui/text';
import { colors } from '@/ui/theme';

const OPTIONS = [
  { value: '0', label: 'On time' },
  ...[15, 30, 45, 60, 90, 120].map((minutes) => ({ value: String(minutes), label: formatDuration(minutes) })),
];

/** Tells patients waiting with the app how far behind the doctor is. Only on a day the doctor works. */
export function DelayChoice({ doctor, today }: { doctor: Doctor; today: string }) {
  const save = useOperation<{ doctorId: string; minutes: number }>('set_delay');
  if (hoursOn(doctor, today).length === 0) return null;
  const minutes = save.isPending ? save.variables.minutes : (doctor.delay?.minutes ?? 0);
  return (
    <>
      <Choice
        label="Is the doctor running late?"
        options={OPTIONS}
        selected={[String(minutes)]}
        onToggle={(value) => {
          if (!save.isPending && Number(value) !== minutes) save.mutate({ doctorId: doctor.id, minutes: Number(value) });
        }}
      />
      <Text variant="caption" color={colors.muted}>Patients waiting today see this in their app, with a new time. Those still on their way who agreed to WhatsApp also get a message.</Text>
      <ErrorNote error={save.error} />
    </>
  );
}
