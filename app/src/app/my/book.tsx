// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import { specialtyName, uuidv7 } from '@clinic/shared';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { isConflict } from '@/api/client';
import type { Slot } from '@/api/types';
import { SlotPicker } from '@/appointments/slot-picker';
import { useMyChange, useMyDoctors, useMyPeople, useMySlots } from '@/my/queries';
import type { MyDoctors, Person } from '@/my/types';
import { Button } from '@/ui/button';
import { Choice } from '@/ui/choice';
import { ErrorNote, Pending } from '@/ui/feedback';
import { Field } from '@/ui/field';
import { Screen } from '@/ui/screen';
import { Text } from '@/ui/text';
import { colors } from '@/ui/theme';

/** Books a visit for someone in the family. */
export default function BookScreen() {
  const { personId, doctorId } = useLocalSearchParams<{ personId?: string; doctorId?: string }>();
  const router = useRouter();
  const people = useMyPeople();
  const doctors = useMyDoctors();
  const retry = () => void Promise.all([people.refetch(), doctors.refetch()]);
  return (
    <Screen back title="Book a visit">
      {!people.data || !doctors.data ? (
        <Pending error={people.error ?? doctors.error} onRetry={retry} />
      ) : people.data.length === 0 ? (
        <>
          <Text color={colors.muted}>First tell us who the visit is for.</Text>
          <Button label="Add a person" onPress={() => router.replace('/my/people/new')} />
        </>
      ) : doctors.data.doctors.length === 0 ? (
        <Text color={colors.muted}>No doctor can be booked in the app right now. Please call the clinic.</Text>
      ) : (
        <BookForm people={people.data} clinic={doctors.data} startWith={{ personId, doctorId }} />
      )}
    </Screen>
  );
}

interface BookFormProps {
  people: Person[];
  clinic: MyDoctors;
  /** Who this page was opened for, and the doctor they should see again. */
  startWith: { personId: string | undefined; doctorId: string | undefined };
}

function BookForm({ people, clinic: { today, lastDay, doctors }, startWith }: BookFormProps) {
  const router = useRouter();
  const [id] = useState(() => uuidv7());
  const [personId, setPersonId] = useState(startWith.personId ?? (people.length === 1 ? people[0]!.id : null));
  // The doctor of an earlier visit may no longer take bookings here.
  const expected = doctors.length === 1 ? doctors[0] : doctors.find((doctor) => doctor.id === startWith.doctorId);
  const [doctorId, setDoctorId] = useState(expected?.id ?? null);
  const [date, setDate] = useState(today);
  const [slot, setSlot] = useState<Slot | null>(null);
  const [reason, setReason] = useState('');
  const slots = useMySlots(doctorId, date);
  const book = useMyChange('book_visit');
  const person = people.find((one) => one.id === personId);

  const submit = () =>
    book.mutate(
      { id, personId, doctorId, when: slot, reason: reason.trim() || null },
      {
        onSuccess: () => router.replace({ pathname: '/my/visits/[id]', params: { id } }),
        // The time may just have gone to someone else, so it has to be picked again.
        onError: (error) => isConflict(error) && setSlot(null),
      },
    );

  return (
    <>
      {people.length > 1 && (
        <Choice
          label="Who is it for?"
          options={people.map(({ id: value, fullName }) => ({ value, label: fullName }))}
          selected={personId ? [personId] : []}
          onToggle={setPersonId}
        />
      )}
      <Choice
        label="Which doctor?"
        options={doctors.map((doctor) => ({ value: doctor.id, label: `${doctor.name}, ${specialtyName(doctor.specialty)}` }))}
        selected={doctorId ? [doctorId] : []}
        onToggle={(chosen) => {
          setDoctorId(chosen);
          setSlot(null);
        }}
      />
      {doctorId && (
        <SlotPicker
          slots={slots}
          date={date}
          today={today}
          latest={lastDay}
          value={slot}
          onDate={(day) => {
            setDate(day);
            setSlot(null);
          }}
          onChange={setSlot}
        />
      )}
      <Field
        label="Reason"
        hint="Optional. For example fever, or follow-up."
        autoCapitalize="sentences"
        maxLength={200}
        value={reason}
        onChangeText={setReason}
      />
      {person && !person.confirmed && (
        <Text variant="caption" color={colors.muted}>
          The clinic confirms the first visits booked here for {person.fullName}. The time is kept for you meanwhile.
        </Text>
      )}
      <ErrorNote error={book.error} />
      <Button
        label={person && !person.confirmed ? 'Ask for this visit' : 'Book visit'}
        busy={book.isPending}
        disabled={!person || !doctorId || !slot}
        onPress={submit}
      />
    </>
  );
}
