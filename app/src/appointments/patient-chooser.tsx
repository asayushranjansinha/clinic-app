// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import { useRouter } from 'expo-router';
import { Plus } from 'lucide-react-native';
import { useState } from 'react';
import { usePatientSearch } from '@/api/queries';
import type { Patient } from '@/api/types';
import { PatientRows } from '@/patients/patient-rows';
import { useSettled } from '@/patients/use-settled';
import { Button } from '@/ui/button';
import { NotSaved, Pending } from '@/ui/feedback';
import { Field } from '@/ui/field';
import { Text } from '@/ui/text';
import { colors } from '@/ui/theme';

/** Finds who a visit is for. Someone new is registered first, and booked from their page. */
export function PatientChooser({ onChoose }: { onChoose: (patient: Patient) => void }) {
  const router = useRouter();
  const [typed, setTyped] = useState('');
  const text = useSettled(typed.trim());
  const { data, error, refetch, isPlaceholderData } = usePatientSearch(text);
  const patients = data?.patients.filter(({ archived }) => !archived);
  return (
    <>
      <Field
        label="Who is it for?"
        hint="Type a name or mobile number."
        autoCapitalize="none"
        autoCorrect={false}
        clearButtonMode="while-editing"
        onChangeText={setTyped}
      />
      <Button label="Register a new patient" kind="soft" icon={Plus} onPress={() => router.replace('/patients/new')} />
      {!patients && <Pending error={error} onRetry={() => void refetch()} />}
      {patients && patients.length > 0 && <PatientRows patients={patients} onChoose={onChoose} />}
      {data?.incomplete && <NotSaved what="Other patients are" />}
      {patients?.length === 0 && !isPlaceholderData && (
        <Text color={colors.muted}>Nobody matches. Check the spelling or register them.</Text>
      )}
    </>
  );
}
