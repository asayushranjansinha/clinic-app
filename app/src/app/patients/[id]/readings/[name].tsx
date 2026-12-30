// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import { READINGS, type ReadingName } from '@clinic/shared';
import { useLocalSearchParams } from 'expo-router';
import { useRecord } from '@/api/queries';
import { readingHistory } from '@/clinical/describe';
import { ReadingTrend } from '@/clinical/reading-trend';
import { Pending } from '@/ui/feedback';
import { Screen } from '@/ui/screen';

export default function ReadingScreen() {
  const { id, name } = useLocalSearchParams<{ id: string; name: ReadingName }>();
  const { data, error, refetch } = useRecord(id);
  return (
    <Screen back title={READINGS[name]?.label ?? 'Health readings'}>
      {data ? (
        <ReadingTrend name={name} history={readingHistory(name, data.visits)} today={data.today} />
      ) : (
        <Pending error={error} onRetry={() => void refetch()} />
      )}
    </Screen>
  );
}
