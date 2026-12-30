// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import { useState } from 'react';
import { useCollections } from '@/api/queries';
import { DayBar } from '@/appointments/day-bar';
import { CollectionsReport } from '@/money/collections-report';
import { Pending } from '@/ui/feedback';
import { Screen } from '@/ui/screen';

export default function CollectionsScreen() {
  const [chosen, setChosen] = useState<string | null>(null);
  const { data, error, refetch } = useCollections(chosen);
  return (
    <Screen back title="Money collected">
      {data ? (
        <>
          <DayBar date={data.date} today={data.today} onChange={(date) => setChosen(date === data.today ? null : date)} />
          <CollectionsReport report={data} />
        </>
      ) : (
        <Pending error={error} onRetry={() => void refetch()} />
      )}
    </Screen>
  );
}
