// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import { useLocalSearchParams } from 'expo-router';
import { useRecord, useSetup } from '@/api/queries';
import { NewTreatment } from '@/clinical/new-treatment';
import { Pending } from '@/ui/feedback';
import { Screen } from '@/ui/screen';

export default function NewTreatmentScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const record = useRecord(id);
  const setup = useSetup();
  const retry = () => void Promise.all([record.refetch(), setup.refetch()]);
  return (
    <Screen back title="Plan a treatment">
      {record.data && setup.data ? (
        <NewTreatment patientId={id} setup={setup.data} conditions={record.data.conditions} />
      ) : (
        <Pending error={record.error ?? setup.error} onRetry={retry} />
      )}
    </Screen>
  );
}
