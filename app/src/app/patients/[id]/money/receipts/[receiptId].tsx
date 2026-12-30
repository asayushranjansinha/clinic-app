// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import { useLocalSearchParams } from 'expo-router';
import { useAccount } from '@/api/queries';
import { ReceiptDetails } from '@/money/receipt-details';
import { Pending } from '@/ui/feedback';
import { Screen } from '@/ui/screen';
import { Text } from '@/ui/text';

export default function ReceiptScreen() {
  const { id, receiptId } = useLocalSearchParams<{ id: string; receiptId: string }>();
  const { data, error, refetch } = useAccount(id);
  const receipt = data?.receipts.find((one) => one.id === receiptId);
  return (
    <Screen back title="Payment">
      {!data && <Pending error={error} onRetry={() => void refetch()} />}
      {data && !receipt && <Text>We could not find this payment.</Text>}
      {receipt && <ReceiptDetails receipt={receipt} />}
    </Screen>
  );
}
