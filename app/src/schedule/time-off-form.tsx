// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import { uuidv7 } from '@clinic/shared';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { useOperation } from '@/api/queries';
import type { Doctor } from '@/api/types';
import { Button } from '@/ui/button';
import { Choice } from '@/ui/choice';
import { ErrorNote } from '@/ui/feedback';
import { Field } from '@/ui/field';
import { DayField, TimeField } from '@/ui/moment-field';
import { Text } from '@/ui/text';
import { colors } from '@/ui/theme';
import { type HoursResult, tellOutsideHours } from './outside-hours';

const KINDS = [
  { value: 'days', label: 'Whole days' },
  { value: 'part', label: 'Part of a day' },
] as const;

export function TimeOffForm({ doctor, today }: { doctor: Doctor; today: string }) {
  const router = useRouter();
  const [id] = useState(() => uuidv7());
  const [kind, setKind] = useState<(typeof KINDS)[number]['value']>('days');
  const [firstDay, setFirstDay] = useState(today);
  const [lastDay, setLastDay] = useState(today);
  const [fromTime, setFromTime] = useState('10:00');
  const [toTime, setToTime] = useState('13:00');
  const [reason, setReason] = useState('');
  const add = useOperation<object, HoursResult>('add_time_off');

  const isPart = kind === 'part';
  const backwards = isPart && toTime <= fromTime;
  const chooseFirstDay = (day: string) => {
    setFirstDay(day);
    if (lastDay < day) setLastDay(day);
  };
  const submit = () =>
    add.mutate(
      {
        id,
        doctorId: doctor.id,
        firstDay,
        lastDay: isPart ? firstDay : lastDay,
        fromTime: isPart ? fromTime : null,
        toTime: isPart ? toTime : null,
        reason: reason.trim() || null,
      },
      {
        onSuccess: ({ outsideHours }) => {
          router.back();
          tellOutsideHours(doctor.name, outsideHours);
        },
      },
    );

  return (
    <>
      <Choice label="How long?" options={KINDS} selected={[kind]} onToggle={setKind} />
      <DayField label={isPart ? 'Day' : 'First day off'} value={firstDay} earliest={today} onChange={chooseFirstDay} />
      {isPart ? (
        <>
          <TimeField label="From" value={fromTime} onChange={setFromTime} />
          <TimeField label="To" value={toTime} onChange={setToTime} />
        </>
      ) : (
        <DayField label="Last day off" value={lastDay} earliest={firstDay} onChange={setLastDay} />
      )}
      {backwards && <Text variant="caption" color={colors.danger}>The end must be later than the start.</Text>}
      <Field
        label="Reason"
        hint="Optional. Only staff see it."
        autoCapitalize="sentences"
        maxLength={100}
        value={reason}
        onChangeText={setReason}
      />
      <ErrorNote error={add.error} />
      <Button label="Save time off" busy={add.isPending} disabled={backwards} onPress={submit} />
    </>
  );
}
