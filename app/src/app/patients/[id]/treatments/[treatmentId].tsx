// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import { useLocalSearchParams } from 'expo-router';
import { useRecord } from '@/api/queries';
import { TreatmentDetails } from '@/clinical/treatment-details';
import { Pending } from '@/ui/feedback';
import { Screen } from '@/ui/screen';
import { Text } from '@/ui/text';

export default function TreatmentScreen() {
  const { id, treatmentId } = useLocalSearchParams<{ id: string; treatmentId: string }>();
  const { data, error, refetch } = useRecord(id);
  const treatment = data?.treatments.find((one) => one.id === treatmentId);
  return (
    <Screen back title="Treatment">
      {!data && <Pending error={error} onRetry={() => void refetch()} />}
      {data && !treatment && <Text>We could not find this treatment.</Text>}
      {data && treatment && <TreatmentDetails treatment={treatment} visits={data.visits} today={data.today} />}
    </Screen>
  );
}
