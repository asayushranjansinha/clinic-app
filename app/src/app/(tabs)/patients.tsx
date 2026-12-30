// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import { useRouter } from 'expo-router';
import { Plus } from 'lucide-react-native';
import { useState } from 'react';
import { RefreshControl } from 'react-native';
import { usePatientSearch } from '@/api/queries';
import { PatientRows } from '@/patients/patient-rows';
import { useSettled } from '@/patients/use-settled';
import { Button } from '@/ui/button';
import { NotSaved, Pending } from '@/ui/feedback';
import { Field } from '@/ui/field';
import { Screen } from '@/ui/screen';
import { Text } from '@/ui/text';
import { colors } from '@/ui/theme';

export default function Patients() {
  const router = useRouter();
  const [typed, setTyped] = useState('');
  const text = useSettled(typed.trim());
  const { data, error, refetch, isRefetching, isPlaceholderData } = usePatientSearch(text);
  return (
    <Screen
      title="Patients"
      softTitle="find or register"
      refreshControl={<RefreshControl refreshing={isRefetching} onRefresh={() => void refetch()} />}
    >
      <Field
        label="Name or mobile number"
        autoCapitalize="none"
        autoCorrect={false}
        clearButtonMode="while-editing"
        returnKeyType="search"
        // The phone keeps the text: writing it back on every render can drop fast typing.
        onChangeText={setTyped}
      />
      <Button label="Register a patient" icon={Plus} onPress={() => router.push('/patients/new')} />
      {data ? (
        <>
          <Text variant="heading">{isPlaceholderData ? 'Searching…' : text ? 'Found' : 'Newest'}</Text>
          {data.patients.length > 0 ? (
            <PatientRows patients={data.patients} />
          ) : (
            !isPlaceholderData && (
              <Text color={colors.muted}>
                {text ? 'Nobody matches. Check the spelling or try their number.' : 'No patients to show yet.'}
              </Text>
            )
          )}
          {data.incomplete && <NotSaved what="Other patients are" />}
          {data.more && (
            <Text variant="caption" color={colors.muted}>
              There are more. Type a name or number to find someone.
            </Text>
          )}
        </>
      ) : (
        <Pending error={error} onRetry={() => void refetch()} />
      )}
    </Screen>
  );
}
