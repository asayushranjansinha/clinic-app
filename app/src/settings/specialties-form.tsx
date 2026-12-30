// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import { SPECIALTIES } from '@clinic/shared';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { useOperation } from '@/api/queries';
import type { ClinicSettings } from '@/api/types';
import { Button } from '@/ui/button';
import { Choice } from '@/ui/choice';
import { ErrorNote } from '@/ui/feedback';
import { Text } from '@/ui/text';
import { colors } from '@/ui/theme';

const OPTIONS = Object.entries(SPECIALTIES).map(([value, label]) => ({ value, label }));

export function SpecialtiesForm({ clinic }: { clinic: ClinicSettings }) {
  const router = useRouter();
  const [chosen, setChosen] = useState(clinic.specialties);
  const [version] = useState(clinic.version);
  const save = useOperation('set_specialties');
  const toggle = (key: string) =>
    setChosen(chosen.includes(key) ? chosen.filter((one) => one !== key) : [...chosen, key]);
  return (
    <>
      <Choice label="What does your clinic offer?" multiple options={OPTIONS} selected={chosen} onToggle={toggle} />
      <Text variant="caption" color={colors.muted}>
        Each specialty brings its own visit notes and services. If you remove one, everything already recorded is kept.
      </Text>
      <ErrorNote error={save.error} />
      <Button
        label="Save changes"
        busy={save.isPending}
        disabled={chosen.length === 0}
        onPress={() => save.mutate({ version, specialties: chosen }, { onSuccess: () => router.back() })}
      />
    </>
  );
}
