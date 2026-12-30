// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import { type BookingMode, type DoctorHours, minutesBetween, WEEKDAYS } from '@clinic/shared';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Alert } from 'react-native';
import { useOperation } from '@/api/queries';
import type { Doctor } from '@/api/types';
import { Button } from '@/ui/button';
import { Choice } from '@/ui/choice';
import { ErrorNote } from '@/ui/feedback';
import { Field } from '@/ui/field';
import { TimeField } from '@/ui/moment-field';
import { Text } from '@/ui/text';
import { colors } from '@/ui/theme';
import { type HoursResult, tellOutsideHours } from './outside-hours';

const DAYS = WEEKDAYS.map(({ weekday, short }) => ({ value: String(weekday), label: short }));
const MODES: readonly { value: BookingMode; label: string }[] = [
  { value: 'time', label: 'Fixed times' },
  { value: 'token', label: 'Token numbers' },
];
const MINUTES = [5, 10, 15, 20, 30, 45, 60].map((minutes) => ({ value: String(minutes), label: String(minutes) }));

interface HoursFormProps {
  doctor: Doctor;
  /** The days being changed, which all have the same hours. Empty when adding. */
  existing: DoctorHours[];
}

export function HoursForm({ doctor, existing }: HoursFormProps) {
  const router = useRouter();
  // Kept as first opened, so the server can refuse to overwrite someone else's change.
  const [replaces] = useState(() => existing.map(({ id, version }) => ({ id, version })));
  const [draft, setDraft] = useState(() => draftOf(existing));
  const set = (changes: Partial<typeof draft>) => setDraft({ ...draft, ...changes });
  const save = useOperation<object, HoursResult>('save_hours');
  const remove = useOperation<object, HoursResult>('remove_hours');

  const { weekdays, opensAt, closesAt, bookingMode, slotMinutes } = draft;
  const maxTokens = bookingMode === 'token' ? Number(draft.maxTokens) : null;
  const tooShort = minutesBetween(opensAt, closesAt) < slotMinutes;
  const ready = weekdays.length > 0 && !tooShort && (maxTokens === null || (Number.isInteger(maxTokens) && maxTokens > 0));

  const toggleDay = (day: string) => {
    const weekday = Number(day);
    set({ weekdays: weekdays.includes(weekday) ? weekdays.filter((d) => d !== weekday) : [...weekdays, weekday] });
  };
  const finish = ({ outsideHours }: HoursResult) => {
    router.back();
    tellOutsideHours(doctor.name, outsideHours);
  };
  const submit = () =>
    save.mutate(
      { doctorId: doctor.id, replaces, weekdays, opensAt, closesAt, bookingMode, slotMinutes, maxTokens },
      { onSuccess: finish },
    );
  const confirmRemoval = () =>
    Alert.alert('Remove these hours?', `Patients can no longer be booked with ${doctor.name} at these times.`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Remove',
        style: 'destructive',
        onPress: () => remove.mutate({ doctorId: doctor.id, hours: replaces }, { onSuccess: finish }),
      },
    ]);

  return (
    <>
      <Choice label="Days" multiple options={DAYS} selected={weekdays.map(String)} onToggle={toggleDay} />
      <TimeField label="From" value={opensAt} onChange={(value) => set({ opensAt: value })} />
      <TimeField label="To" value={closesAt} onChange={(value) => set({ closesAt: value })} />
      {tooShort && (
        <Text variant="caption" color={colors.danger}>
          The end must be at least {slotMinutes} minutes after the start.
        </Text>
      )}
      <Choice
        label="How do patients come?"
        options={MODES}
        selected={[bookingMode]}
        onToggle={(value) => set({ bookingMode: value })}
      />
      {bookingMode === 'token' && (
        <Field
          label="How many tokens?"
          hint="For these hours on each day. Booking stops once all are given."
          keyboardType="number-pad"
          maxLength={3}
          value={draft.maxTokens}
          onChangeText={(value) => set({ maxTokens: value })}
        />
      )}
      <Choice
        label={bookingMode === 'token' ? 'Usual minutes per patient' : 'Minutes per patient'}
        options={MINUTES}
        selected={[String(slotMinutes)]}
        onToggle={(value) => set({ slotMinutes: Number(value) })}
      />
      <ErrorNote error={save.error ?? remove.error} />
      <Button label="Save hours" busy={save.isPending} disabled={!ready || remove.isPending} onPress={submit} />
      {replaces.length > 0 && (
        <Button
          label="Remove these hours"
          kind="danger"
          busy={remove.isPending}
          disabled={save.isPending}
          onPress={confirmRemoval}
        />
      )}
    </>
  );
}

function draftOf([first, ...others]: DoctorHours[]) {
  return {
    weekdays: first ? [first, ...others].map(({ weekday }) => weekday) : [],
    opensAt: first?.opensAt ?? '10:00',
    closesAt: first?.closesAt ?? '13:00',
    bookingMode: first?.bookingMode ?? ('time' as BookingMode),
    slotMinutes: first?.slotMinutes ?? 15,
    maxTokens: first?.maxTokens ? String(first.maxTokens) : '',
  };
}
