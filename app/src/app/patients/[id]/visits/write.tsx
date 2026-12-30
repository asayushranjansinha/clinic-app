// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import { useLocalSearchParams } from 'expo-router';
import { usePatient, useRecord, useSetup } from '@/api/queries';
import { VisitEditor } from '@/clinical/visit-editor';
import { Pending } from '@/ui/feedback';
import { Screen } from '@/ui/screen';

/** Writes, continues or corrects the notes of one visit. */
export default function WriteVisitScreen() {
  const { id, visitId, appointmentId } = useLocalSearchParams<{ id: string; visitId?: string; appointmentId?: string }>();
  const patient = usePatient(id);
  const record = useRecord(id);
  const setup = useSetup();
  const retry = () => void Promise.all([patient.refetch(), record.refetch(), setup.refetch()]);
  const visit = record.data?.visits.find(
    (one) => one.id === visitId || (appointmentId !== undefined && one.appointmentId === appointmentId),
  );
  return (
    <Screen back title="Visit notes">
      {patient.data && record.data && setup.data ? (
        <VisitEditor
          patient={patient.data.patient}
          record={record.data}
          setup={setup.data}
          appointmentId={visit?.appointmentId ?? appointmentId ?? null}
          visit={visit}
        />
      ) : (
        <Pending error={patient.error ?? record.error ?? setup.error} onRetry={retry} />
      )}
    </Screen>
  );
}
