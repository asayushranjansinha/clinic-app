// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import { useLocalSearchParams } from 'expo-router';
import { useRecord, useSetup } from '@/api/queries';
import { ChartConditions } from '@/clinical/chart-conditions';
import { Pending } from '@/ui/feedback';
import { Screen } from '@/ui/screen';

export default function ChartScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const record = useRecord(id);
  const setup = useSetup();
  const retry = () => void Promise.all([record.refetch(), setup.refetch()]);
  return (
    <Screen back title="Lasting conditions">
      {record.data && setup.data ? (
        <ChartConditions patientId={id} chart={setup.data.chartKind} conditions={record.data.conditions} />
      ) : (
        <Pending error={record.error ?? setup.error} onRetry={retry} />
      )}
    </Screen>
  );
}
