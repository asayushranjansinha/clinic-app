// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import { useLocalSearchParams } from 'expo-router';
import { useRecord } from '@/api/queries';
import { VisitNotes } from '@/clinical/visit-notes';
import { Pending } from '@/ui/feedback';
import { Screen } from '@/ui/screen';
import { Text } from '@/ui/text';

export default function VisitScreen() {
  const { id, visitId } = useLocalSearchParams<{ id: string; visitId: string }>();
  const { data, error, refetch } = useRecord(id);
  const visit = data?.visits.find((one) => one.id === visitId);
  return (
    <Screen back title="Visit notes">
      {!data && <Pending error={error} onRetry={() => void refetch()} />}
      {data && !visit && <Text>We could not find these notes.</Text>}
      {data && visit && <VisitNotes visit={visit} today={data.today} />}
    </Screen>
  );
}
