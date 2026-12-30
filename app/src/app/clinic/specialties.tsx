// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import { useClinicSettings } from '@/api/queries';
import { SpecialtiesForm } from '@/settings/specialties-form';
import { Pending } from '@/ui/feedback';
import { Screen } from '@/ui/screen';

export default function SpecialtiesScreen() {
  const { data: clinic, error, refetch } = useClinicSettings();
  return (
    <Screen back title="Specialties">
      {clinic ? <SpecialtiesForm clinic={clinic} /> : <Pending error={error} onRetry={() => void refetch()} />}
    </Screen>
  );
}
