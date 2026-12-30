// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import { RELATIONS } from '@clinic/shared';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { CalendarPlus, Pencil, ShieldCheck } from 'lucide-react-native';
import { Alert } from 'react-native';
import { splitVisits } from '@/my/describe';
import { useMyChange, useMyPeople, useMyVisits } from '@/my/queries';
import { RecordLinks } from '@/my/record-links';
import type { Person } from '@/my/types';
import { VisitRows } from '@/my/visit-rows';
import { describePerson } from '@/patients/describe';
import { Button } from '@/ui/button';
import { ErrorNote, Pending } from '@/ui/feedback';
import { List, Row } from '@/ui/list';
import { ProfileHead } from '@/ui/profile-head';
import { Screen } from '@/ui/screen';
import { Text } from '@/ui/text';
import { colors } from '@/ui/theme';

/** One person of the family and what can be done for them. */
export default function PersonScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { data: people, error, refetch } = useMyPeople();
  // Owned by the page, which stays while the person disappears from the list.
  const remove = useMyChange('remove_person');
  const person = people?.find((one) => one.id === id);

  const confirmRemoval = ({ fullName }: Person) =>
    Alert.alert(`Remove ${fullName}?`, 'You will no longer see or book their visits here. The clinic keeps its own records.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Remove', style: 'destructive', onPress: () => remove.mutate({ id }, { onSuccess: () => router.back() }) },
    ]);

  return (
    <Screen back title={person ? RELATIONS[person.relation] : 'Family'}>
      {!people && <Pending error={error} onRetry={() => void refetch()} />}
      {people && !person && !remove.isPending && !remove.isSuccess && (
        <Text color={colors.muted}>This person is no longer in your family list.</Text>
      )}
      {person && (
        <>
          <ProfileHead name={person.fullName} detail={describePerson(person)} />
          <List>
            <Row
              icon={ShieldCheck}
              title={person.confirmed ? 'Confirmed by the clinic' : 'Not confirmed yet'}
              detail={
                person.confirmed
                  ? 'The records below are open to you, and visits you book are confirmed at once.'
                  : 'At the first visit the clinic checks who this is. Until then it answers each visit you ask for.'
              }
            />
          </List>
          <Button
            label="Book a visit"
            icon={CalendarPlus}
            onPress={() => router.push({ pathname: '/my/book', params: { personId: id } })}
          />
          <Coming personId={id} />
          <RecordLinks person={person} />
          <Button
            label="Edit details"
            kind="soft"
            icon={Pencil}
            onPress={() => router.push({ pathname: '/my/people/[id]/edit', params: { id } })}
          />
          <ErrorNote error={remove.error} />
          <Button label="Remove from this app" kind="danger" busy={remove.isPending} onPress={() => confirmRemoval(person)} />
        </>
      )}
    </Screen>
  );
}

function Coming({ personId }: { personId: string }) {
  const { data } = useMyVisits();
  if (!data) return null;
  const { coming } = splitVisits(data.visits.filter(({ person }) => person.id === personId), data.today);
  if (coming.length === 0) return null;
  return <VisitRows visits={coming} today={data.today} showPerson={false} />;
}
