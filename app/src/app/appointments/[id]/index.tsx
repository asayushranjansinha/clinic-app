// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import { useLocalSearchParams } from 'expo-router';
import { useAppointment } from '@/api/queries';
import { AppointmentSteps } from '@/appointments/appointment-steps';
import { AppointmentSummary } from '@/appointments/appointment-summary';
import { Pending } from '@/ui/feedback';
import { Screen } from '@/ui/screen';

export default function AppointmentScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { data, error, refetch } = useAppointment(id);
  return (
    <Screen back title="Visit">
      {data ? (
        <>
          <AppointmentSummary appointment={data.appointment} today={data.today} />
          <AppointmentSteps appointment={data.appointment} today={data.today} />
        </>
      ) : (
        <Pending error={error} onRetry={() => void refetch()} />
      )}
    </Screen>
  );
}
