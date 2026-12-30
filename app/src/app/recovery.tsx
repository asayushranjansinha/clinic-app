// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import { useState } from 'react';
import { useRecovery } from '@/api/queries';
import type { LostReason, Recovery } from '@/api/types';
import { REASON_KINDS } from '@/recovery/describe';
import { LostPeople } from '@/recovery/lost-people';
import { ResultsCard } from '@/recovery/results-card';
import { FilterBar } from '@/ui/choice';
import { Pending } from '@/ui/feedback';
import { Screen } from '@/ui/screen';
import { Text } from '@/ui/text';
import { colors } from '@/ui/theme';

type Filter = LostReason['kind'] | 'all';
const FILTERS: readonly { value: Filter; label: string }[] = [{ value: 'all', label: 'Everyone' }, ...REASON_KINDS];

/** Patients who dropped out, for the owner to win back. */
export default function RecoveryScreen() {
  const { data, error, refetch } = useRecovery();
  return (
    <Screen back title="Bring patients back" onRefresh={refetch}>
      {data ? <Lists recovery={data} /> : <Pending error={error} onRetry={() => void refetch()} />}
    </Screen>
  );
}

function Lists({ recovery: { today, people, results } }: { recovery: Recovery }) {
  const [filter, setFilter] = useState<Filter>('all');
  const matching = people.filter(({ reasons }) => filter === 'all' || reasons.some(({ kind }) => kind === filter));
  const inStanding = (standing: string) => matching.filter((person) => person.standing === standing);
  return (
    <>
      <ResultsCard results={results} />
      {people.length > 0 && <FilterBar label="Show" options={FILTERS} selected={filter} onSelect={setFilter} />}
      {matching.length === 0 && (
        <Text color={colors.muted}>
          {people.length > 0
            ? 'Nobody is here for this reason.'
            : 'Everyone is on track. Patients who miss a visit, stop a treatment, skip a check-up or owe money will show up here.'}
        </Text>
      )}
      <LostPeople key={`to-contact-${filter}`} title="To contact" people={inStanding('to_contact')} today={today} />
      <LostPeople key={`contacted-${filter}`} title="Waiting for an answer" people={inStanding('contacted')} today={today} />
    </>
  );
}
