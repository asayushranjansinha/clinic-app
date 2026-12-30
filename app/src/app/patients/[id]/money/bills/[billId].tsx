// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import { useLocalSearchParams } from 'expo-router';
import { useAccount } from '@/api/queries';
import { BillDetails } from '@/money/bill-details';
import { Pending } from '@/ui/feedback';
import { Screen } from '@/ui/screen';
import { Text } from '@/ui/text';

export default function BillScreen() {
  const { id, billId } = useLocalSearchParams<{ id: string; billId: string }>();
  const { data, error, refetch } = useAccount(id);
  const bill = data?.bills.find((one) => one.id === billId);
  return (
    <Screen back title="Bill">
      {!data && <Pending error={error} onRetry={() => void refetch()} />}
      {data && !bill && <Text>We could not find this bill.</Text>}
      {bill && <BillDetails bill={bill} />}
    </Screen>
  );
}
