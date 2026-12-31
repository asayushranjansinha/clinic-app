// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import { useLocalSearchParams } from 'expo-router';
import { useAccount } from '@/api/queries';
import { GiveBackForm } from '@/money/payment-form';
import { Pending } from '@/ui/feedback';
import { Screen } from '@/ui/screen';

export default function GiveBackScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { data, error, refetch } = useAccount(id);
  return (
    <Screen back title="Give money back">
      {data ? (
        <GiveBackForm patientId={id} advance={data.advance} onlineAdvance={data.onlineAdvance} />
      ) : (
        <Pending error={error} onRetry={() => void refetch()} />
      )}
    </Screen>
  );
}
