// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { isConflict } from '@/api/client';
import type { Slot } from '@/api/types';
import { SlotPicker } from '@/appointments/slot-picker';
import { describeWhen } from '@/my/describe';
import { useMyChange, useMyDoctors, useMySlots, useMyVisits } from '@/my/queries';
import type { MyDoctors, MyVisit } from '@/my/types';
import { Button } from '@/ui/button';
import { ErrorNote, Pending } from '@/ui/feedback';
import { Screen } from '@/ui/screen';
import { Text } from '@/ui/text';
import { colors } from '@/ui/theme';

/** Moves a visit to another time with the same doctor. */
export default function MoveMyVisitScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const mine = useMyVisits();
  const doctors = useMyDoctors();
  const visit = mine.data?.visits.find((one) => one.id === id);
  const retry = () => void Promise.all([mine.refetch(), doctors.refetch()]);
  return (
    <Screen back title="Move visit">
      {(!mine.data || !doctors.data) && <Pending error={mine.error ?? doctors.error} onRetry={retry} />}
      {mine.data && !visit && <Text color={colors.muted}>We could not find this visit.</Text>}
      {visit && doctors.data && <MoveForm visit={visit} clinic={doctors.data} />}
    </Screen>
  );
}

function MoveForm({ visit, clinic: { today, lastDay } }: { visit: MyVisit; clinic: MyDoctors }) {
  const router = useRouter();
  const [date, setDate] = useState(visit.date > today ? visit.date : today);
  const [slot, setSlot] = useState<Slot | null>(null);
  const slots = useMySlots(visit.doctor.id, date, visit.id);
  const move = useMyChange('move_visit');
  const submit = () =>
    move.mutate(
      { id: visit.id, version: visit.version, when: slot },
      {
        onSuccess: () => router.back(),
        onError: (error) => isConflict(error) && setSlot(null),
      },
    );
  return (
    <>
      <Text color={colors.muted}>
        Now: {describeWhen(visit, today)} with {visit.doctor.name}
      </Text>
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
      <ErrorNote error={move.error} />
      <Button label="Move visit" busy={move.isPending} disabled={!slot} onPress={submit} />
    </>
  );
}
