// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import { useRouter } from 'expo-router';
import { CalendarPlus } from 'lucide-react-native';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { splitVisits } from '@/my/describe';
import { useMyPeople, useMyVisits } from '@/my/queries';
import type { MyVisit } from '@/my/types';
import { VisitRows } from '@/my/visit-rows';
import { Button } from '@/ui/button';
import { FilterBar } from '@/ui/choice';
import { Pending } from '@/ui/feedback';
import { Screen } from '@/ui/screen';
import { Text } from '@/ui/text';
import { colors, space } from '@/ui/theme';

const EVERYONE = 'everyone';

/** Every visit of the family, those to come first. */
export default function MyVisitsScreen() {
  const router = useRouter();
  const people = useMyPeople().data ?? [];
  const { data, error, refetch } = useMyVisits();
  const [chosen, setChosen] = useState(EVERYONE);
  // Someone taken out of the family must not leave the list filtered by them.
  const personId = people.some(({ id }) => id === chosen) ? chosen : EVERYONE;
  const shown = data?.visits.filter(({ person }) => personId === EVERYONE || person.id === personId) ?? [];
  const { coming, earlier } = splitVisits(shown, data?.today ?? '');
  const showPerson = people.length > 1 && personId === EVERYONE;
  return (
    <Screen title="Visits" softTitle="past and coming" onRefresh={refetch}>
      {people.length > 0 && (
        <Button
          label="Book a visit"
          icon={CalendarPlus}
          onPress={() =>
            router.push({ pathname: '/my/book', params: personId === EVERYONE ? {} : { personId } })
          }
        />
      )}
      {people.length > 1 && (
        <FilterBar
          label="Person"
          options={[{ value: EVERYONE, label: 'Everyone' }, ...people.map(({ id, fullName }) => ({ value: id, label: fullName }))]}
          selected={personId}
          onSelect={setChosen}
        />
      )}
      {data ? (
        <>
          <Section title="Coming up" none="No visit booked." visits={coming} today={data.today} showPerson={showPerson} />
          {earlier.length > 0 && <Section title="Earlier" visits={earlier} today={data.today} showPerson={showPerson} />}
        </>
      ) : (
        <Pending error={error} onRetry={() => void refetch()} />
      )}
    </Screen>
  );
}

interface SectionProps {
  title: string;
  none?: string;
  visits: MyVisit[];
  today: string;
  showPerson: boolean;
}

function Section({ title, none, visits, today, showPerson }: SectionProps) {
  return (
    <View style={styles.section}>
      <Text variant="heading">{title}</Text>
      {visits.length > 0 ? (
        <VisitRows visits={visits} today={today} showPerson={showPerson} />
      ) : (
        <Text color={colors.muted}>{none}</Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({ section: { gap: space.md } });
