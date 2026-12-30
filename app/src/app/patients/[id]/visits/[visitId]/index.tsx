// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import { useLocalSearchParams } from 'expo-router';
import { usePatient, useRecord } from '@/api/queries';
import { VisitNotes } from '@/clinical/visit-notes';
import { PatientFiles } from '@/files/patient-files';
import { VisitPrescription } from '@/prescriptions/visit-prescription';
import { Pending } from '@/ui/feedback';
import { Screen } from '@/ui/screen';
import { Text } from '@/ui/text';

export default function VisitScreen() {
  const { id, visitId } = useLocalSearchParams<{ id: string; visitId: string }>();
  const patient = usePatient(id);
  const record = useRecord(id);
  const visit = record.data?.visits.find((one) => one.id === visitId);
  const isReady = patient.data && record.data;
  return (
    <Screen back title="Visit notes">
      {!isReady && (
        <Pending
          error={patient.error ?? record.error}
          onRetry={() => void Promise.all([patient.refetch(), record.refetch()])}
        />
      )}
      {isReady && !visit && <Text>We could not find these notes.</Text>}
      {isReady && visit && (
        <VisitNotes visit={visit} today={record.data.today}>
          <VisitPrescription
            patient={patient.data.patient}
            visit={visit}
            prescription={record.data.prescriptions.find((one) => one.visitId === visitId)}
          />
          <PatientFiles
            patientId={id}
            visitId={visitId}
            files={record.data.files}
            today={record.data.today}
            canAdd={!patient.data.patient.archived}
          />
        </VisitNotes>
      )}
    </Screen>
  );
}
