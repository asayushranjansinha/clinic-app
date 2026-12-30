// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import { useLocalSearchParams } from 'expo-router';
import { useAppointment } from '@/api/queries';
import { AppointmentSteps } from '@/appointments/appointment-steps';
import { AppointmentSummary } from '@/appointments/appointment-summary';
import { NotesButton } from '@/clinical/notes-button';
import { MoneySummary } from '@/money/money-summary';
import { usePermissions } from '@/session/use-session';
import { Pending } from '@/ui/feedback';
import { Screen } from '@/ui/screen';

export default function AppointmentScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { data, error, refetch } = useAppointment(id);
  const may = usePermissions();
  return (
    <Screen back title="Visit">
      {data ? (
        <>
          <AppointmentSummary appointment={data.appointment} today={data.today} />
          {may('clinical.write') && <NotesButton appointment={data.appointment} today={data.today} />}
          <AppointmentSteps appointment={data.appointment} today={data.today} />
          {may('payments.take') && <MoneySummary patientId={data.appointment.patient.id} />}
        </>
      ) : (
        <Pending error={error} onRetry={() => void refetch()} />
      )}
    </Screen>
  );
}
