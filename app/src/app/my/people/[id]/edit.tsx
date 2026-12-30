// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { draftOf, PersonForm, personOf } from '@/my/person-form';
import { useMyChange, useMyPeople } from '@/my/queries';
import type { Person } from '@/my/types';
import { Button } from '@/ui/button';
import { ErrorNote, Pending } from '@/ui/feedback';
import { Screen } from '@/ui/screen';
import { Text } from '@/ui/text';
import { colors } from '@/ui/theme';

export default function EditPersonScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { data: people, error, refetch } = useMyPeople();
  const person = people?.find((one) => one.id === id);
  const canBeSelf = !people?.some((one) => one.relation === 'self' && one.id !== id);
  return (
    <Screen back title="Edit details">
      {person && <EditPerson person={person} canBeSelf={canBeSelf} />}
      {!people && <Pending error={error} onRetry={() => void refetch()} />}
      {people && !person && <Text color={colors.muted}>This person is no longer in your family list.</Text>}
    </Screen>
  );
}

function EditPerson({ person, canBeSelf }: { person: Person; canBeSelf: boolean }) {
  const router = useRouter();
  // The version the form was filled from. A newer one must be refused, not silently overwritten.
  const [version] = useState(person.version);
  const [draft, setDraft] = useState(() => draftOf(person));
  const update = useMyChange('update_person');
  const changed = personOf(draft);
  const save = () =>
    changed && update.mutate({ id: person.id, version, ...changed }, { onSuccess: () => router.back() });
  return (
    <>
      {person.confirmed && (
        <Text color={colors.muted}>
          The clinic confirmed the name and age of {person.fullName}. Ask them if something there is wrong.
        </Text>
      )}
      <PersonForm draft={draft} onChange={setDraft} canBeSelf={canBeSelf} confirmed={person.confirmed} />
      <ErrorNote error={update.error} />
      <Button label="Save changes" busy={update.isPending} disabled={!changed} onPress={save} />
    </>
  );
}
