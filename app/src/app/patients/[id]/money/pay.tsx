// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import { useLocalSearchParams } from 'expo-router';
import { useAccount } from '@/api/queries';
import { dueOn } from '@/money/describe';
import { PaymentForm } from '@/money/payment-form';
import { NotSaved, Pending } from '@/ui/feedback';
import { Screen } from '@/ui/screen';

/** Takes a payment, for a chosen bill first when one is given. */
export default function PayScreen() {
  const { id, billId } = useLocalSearchParams<{ id: string; billId?: string }>();
  const { data, error, refetch } = useAccount(id);
  const bill = data?.bills.find((one) => one.id === billId);
  return (
    <Screen back title="Take a payment">
      {data ? (
        <>
          {data.incomplete && <NotSaved what="Earlier bills and payments are" />}
          <PaymentForm patientId={id} due={data.due} isDueKnown={!data.incomplete} bill={bill && { id: bill.id, due: dueOn(bill) }} />
        </>
      ) : (
        <Pending error={error} onRetry={() => void refetch()} />
      )}
    </Screen>
  );
}
