// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import { useClinicSettings } from '@/api/queries';
import { ClinicDetailsForm } from '@/settings/clinic-details-form';
import { Pending } from '@/ui/feedback';
import { Screen } from '@/ui/screen';

export default function ClinicDetailsScreen() {
  const { data: clinic, error, refetch } = useClinicSettings();
  return (
    <Screen back title="Clinic details">
      {clinic ? <ClinicDetailsForm clinic={clinic} /> : <Pending error={error} onRetry={() => void refetch()} />}
    </Screen>
  );
}
