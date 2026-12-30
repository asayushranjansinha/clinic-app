// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import { useLocalSearchParams } from 'expo-router';
import { usePatient, useRecord, useSetup } from '@/api/queries';
import { PrescriptionEditor } from '@/prescriptions/prescription-editor';
import { Pending } from '@/ui/feedback';
import { Screen } from '@/ui/screen';

/** Writes or changes the prescription of one visit. */
export default function WritePrescriptionScreen() {
  const { id, visitId } = useLocalSearchParams<{ id: string; visitId: string }>();
  const patient = usePatient(id);
  const record = useRecord(id);
  const setup = useSetup();
  const retry = () => void Promise.all([patient.refetch(), record.refetch(), setup.refetch()]);
  return (
    <Screen back title="Prescription">
      {patient.data && record.data && setup.data ? (
        <PrescriptionEditor
          patient={patient.data.patient}
          visitId={visitId}
          setup={setup.data}
          current={record.data.prescriptions.find((one) => one.visitId === visitId)}
        />
      ) : (
        <Pending error={patient.error ?? record.error ?? setup.error} onRetry={retry} />
      )}
    </Screen>
  );
}
