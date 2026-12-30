// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import { useLocalSearchParams } from 'expo-router';
import { useAccount, useServices } from '@/api/queries';
import { NewBill } from '@/money/new-bill';
import { Pending } from '@/ui/feedback';
import { Screen } from '@/ui/screen';

export default function NewBillScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const account = useAccount(id);
  const services = useServices();
  const retry = () => void Promise.all([account.refetch(), services.refetch()]);
  return (
    <Screen back title="Make a bill">
      {account.data && services.data ? (
        <NewBill
          patientId={id}
          unbilled={account.data.unbilled}
          services={services.data.filter((service) => service.active)}
        />
      ) : (
        <Pending error={account.error ?? services.error} onRetry={retry} />
      )}
    </Screen>
  );
}
