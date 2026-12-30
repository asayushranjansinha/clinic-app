// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { Alert } from 'react-native';
import { useOperation, usePatient } from '@/api/queries';
import type { Patient } from '@/api/types';
import { detailsOf, draftOf, PatientForm } from '@/patients/patient-form';
import { Button } from '@/ui/button';
import { ErrorNote, Pending } from '@/ui/feedback';
import { Screen } from '@/ui/screen';

export default function EditPatientScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { data, error, refetch } = usePatient(id);
  return (
    <Screen back title="Edit details">
      {data ? <EditPatient patient={data.patient} /> : <Pending error={error} onRetry={() => void refetch()} />}
    </Screen>
  );
}

function EditPatient({ patient }: { patient: Patient }) {
  const router = useRouter();
  // The version the form was filled from. A newer one must be refused, not silently overwritten.
  const [version] = useState(patient.version);
  const [draft, setDraft] = useState(() => draftOf(patient));
  const update = useOperation('update_patient');
  const details = detailsOf(draft);

  const save = (archived: boolean) =>
    details && update.mutate({ id: patient.id, version, archived, details }, { onSuccess: () => router.back() });

  const confirmRemoval = () =>
    Alert.alert(`Remove ${patient.fullName} from the list?`, 'Their records are kept, and you can still find them by searching.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Remove', style: 'destructive', onPress: () => save(true) },
    ]);

  return (
    <>
      <PatientForm draft={draft} onChange={setDraft} />
      <ErrorNote error={update.error} />
      <Button
        label={patient.archived ? 'Save and add back' : 'Save changes'}
        busy={update.isPending}
        disabled={!details}
        onPress={() => save(false)}
      />
      {!patient.archived && (
        <Button label="Remove from patient list" kind="danger" disabled={!details || update.isPending} onPress={confirmRemoval} />
      )}
    </>
  );
}
