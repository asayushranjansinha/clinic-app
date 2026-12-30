// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import { useLocalSearchParams } from 'expo-router';
import type { ReactNode } from 'react';
import { useDoctors } from '@/api/queries';
import type { Doctor } from '@/api/types';
import { Pending } from '@/ui/feedback';
import { Screen } from '@/ui/screen';
import { Text } from '@/ui/text';

interface DoctorPageProps {
  title: string;
  children: (doctor: Doctor, today: string) => ReactNode;
}

/** A page about the doctor named in the address, shown once they are loaded. */
export function DoctorPage({ title, children }: DoctorPageProps) {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { data, error, refetch } = useDoctors();
  const doctor = data?.doctors.find((candidate) => candidate.id === id);
  return (
    <Screen back title={title}>
      {data && doctor ? (
        children(doctor, data.today)
      ) : data ? (
        <Text>This doctor no longer works here.</Text>
      ) : (
        <Pending error={error} onRetry={() => void refetch()} />
      )}
    </Screen>
  );
}
