// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import { useLocalSearchParams } from 'expo-router';
import { useAccount, usePatient } from '@/api/queries';
import { BillDetails } from '@/money/bill-details';
import { Pending } from '@/ui/feedback';
import { Screen } from '@/ui/screen';
import { Text } from '@/ui/text';

export default function BillScreen() {
  const { id, billId } = useLocalSearchParams<{ id: string; billId: string }>();
  const account = useAccount(id);
  const patient = usePatient(id);
  const bill = account.data?.bills.find((one) => one.id === billId);
  const isReady = account.data && patient.data;
  return (
    <Screen back title="Bill">
      {!isReady && (
        <Pending
          error={account.error ?? patient.error}
          onRetry={() => void Promise.all([account.refetch(), patient.refetch()])}
        />
      )}
      {isReady && !bill && <Text>We could not find this bill.</Text>}
      {isReady && bill && <BillDetails bill={bill} patient={patient.data.patient} />}
    </Screen>
  );
}
