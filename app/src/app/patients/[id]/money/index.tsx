// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import { useLocalSearchParams } from 'expo-router';
import { useAccount, usePatient } from '@/api/queries';
import { PatientAccount } from '@/money/patient-account';
import { Pending } from '@/ui/feedback';
import { Screen } from '@/ui/screen';

export default function MoneyScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const patient = usePatient(id);
  const account = useAccount(id);
  const retry = () => void Promise.all([patient.refetch(), account.refetch()]);
  return (
    <Screen back title="Bills and payments">
      {patient.data && account.data ? (
        <PatientAccount patientId={id} name={patient.data.patient.fullName} account={account.data} />
      ) : (
        <Pending error={patient.error ?? account.error} onRetry={retry} />
      )}
    </Screen>
  );
}
