// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import { useLocalSearchParams } from 'expo-router';
import { useOperation, usePatient, useRecord } from '@/api/queries';
import { HistoryPage } from '@/clinical/history-page';
import { usePermissions } from '@/session/use-session';
import { NotSaved, Pending } from '@/ui/feedback';
import { formatFullDate } from '@/ui/format';
import { Screen } from '@/ui/screen';

export default function PatientHistoryScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const patient = usePatient(id);
  const record = useRecord(id);
  const may = usePermissions();
  const save = useOperation('save_history');
  const isReady = patient.data && record.data;
  const history = record.data?.history;
  return (
    <Screen back title="Medical history">
      {!isReady && (
        <Pending
          error={patient.error ?? record.error}
          onRetry={() => void Promise.all([patient.refetch(), record.refetch()])}
        />
      )}
      {isReady && !history && <NotSaved what="The medical history is" />}
      {isReady && history && (
        <HistoryPage
          history={history}
          savedLine={history.saved && `Filled in by ${history.saved.name}, ${formatFullDate(history.saved.on)}`}
          intro={`Ask ${patient.data.patient.fullName} these questions, or let them answer in the app.`}
          canEdit={may('clinical.write') && !patient.data.patient.archived}
          isBusy={save.isPending}
          error={save.error}
          onSave={(change, onSaved) => save.mutate({ patientId: id, ...change }, { onSuccess: onSaved })}
        />
      )}
    </Screen>
  );
}
