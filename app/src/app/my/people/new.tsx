// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import { uuidv7 } from '@clinic/shared';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { type PersonDraft, PersonForm, personOf } from '@/my/person-form';
import { useMyChange, useMyPeople } from '@/my/queries';
import type { Person } from '@/my/types';
import { Button } from '@/ui/button';
import { ErrorNote, Pending } from '@/ui/feedback';
import { Screen } from '@/ui/screen';

export default function NewPersonScreen() {
  const { data: people, error, refetch } = useMyPeople();
  return (
    <Screen back title="Add a person">
      {people ? <NewPerson people={people} /> : <Pending error={error} onRetry={() => void refetch()} />}
    </Screen>
  );
}

function NewPerson({ people }: { people: Person[] }) {
  const router = useRouter();
  const [id] = useState(() => uuidv7());
  // Both are fixed at the start, because once saved this person is in the list too.
  const [canBeSelf] = useState(() => !people.some(({ relation }) => relation === 'self'));
  const [isFirst] = useState(people.length === 0);
  const [draft, setDraft] = useState<PersonDraft>({
    relation: canBeSelf ? 'self' : null,
    fullName: '',
    age: '',
    gender: null,
    whatsappOk: false,
  });
  const add = useMyChange('add_person');
  const person = personOf(draft);
  // The first person is added in order to book, so that comes right after.
  const goOn = () =>
    isFirst
      ? router.replace({ pathname: '/my/book', params: { personId: id } })
      : router.replace({ pathname: '/my/people/[id]', params: { id } });
  return (
    <>
      <PersonForm draft={draft} onChange={setDraft} canBeSelf={canBeSelf} />
      <ErrorNote error={add.error} />
      <Button
        label={isFirst ? 'Save and pick a time' : 'Add'}
        busy={add.isPending}
        disabled={!person}
        onPress={() => person && add.mutate({ id, ...person }, { onSuccess: goOn })}
      />
    </>
  );
}
