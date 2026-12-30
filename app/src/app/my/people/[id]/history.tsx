// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import { useQuery } from '@tanstack/react-query';
import { useLocalSearchParams } from 'expo-router';
import { HistoryPage } from '@/clinical/history-page';
import { myHistory, useMyChange, useMyPeople } from '@/my/queries';
import { Pending } from '@/ui/feedback';
import { formatFullDate } from '@/ui/format';
import { Screen } from '@/ui/screen';

export default function MyHistoryScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const person = useMyPeople().data?.find((one) => one.id === id);
  const { data: history, error, refetch } = useQuery(myHistory(id));
  const save = useMyChange('save_history');
  return (
    <Screen back title="Medical history">
      {history ? (
        <HistoryPage
          canEdit
          history={history}
          savedLine={history.savedOn && `Last changed ${formatFullDate(history.savedOn)}`}
          intro={`Your answers about ${person?.fullName ?? 'this person'} help the doctor choose a safe treatment. Skip what you do not know.`}
          isBusy={save.isPending}
          error={save.error}
          onSave={(change, onSaved) => save.mutate({ personId: id, ...change }, { onSuccess: onSaved })}
        />
      ) : (
        <Pending error={error} onRetry={() => void refetch()} />
      )}
    </Screen>
  );
}
