// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import { uuidv7 } from '@clinic/shared';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { isConflict } from '@/api/client';
import { useOpenSessions, useOperation } from '@/api/queries';
import type { Doctor, Patient, Slot } from '@/api/types';
import { describePerson } from '@/patients/describe';
import { useSession } from '@/session/use-session';
import { Avatar } from '@/ui/avatar';
import { Button } from '@/ui/button';
import { Choice } from '@/ui/choice';
import { ErrorNote } from '@/ui/feedback';
import { Field } from '@/ui/field';
import { List, Row } from '@/ui/list';
import { SlotPicker } from './slot-picker';

const ARRIVALS = [
  { value: 'now', label: 'Here now' },
  { value: 'later', label: 'Coming later' },
] as const;
const YES_NO = [
  { value: 'no', label: 'No' },
  { value: 'yes', label: 'Yes' },
] as const;

interface BookingFormProps {
  patient: Patient;
  doctors: Doctor[];
  today: string;
  /** Where the person was when they started, so the form opens on the same day and doctor. */
  start: { doctorId: string | undefined; date: string | undefined; hereNow: boolean };
  onChangePatient: () => void;
}

export function BookingForm({ patient, doctors, today, start, onChangePatient }: BookingFormProps) {
  const router = useRouter();
  const me = useSession()?.user.id;
  const [id] = useState(() => uuidv7());
  const [doctorId, setDoctorId] = useState(() => firstDoctor(doctors, [start.doctorId, me]));
  const [arrival, setArrival] = useState<'now' | 'later'>(start.hereNow ? 'now' : 'later');
  const [date, setDate] = useState(start.date && start.date > today ? start.date : today);
  const [slot, setSlot] = useState<Slot | null>(null);
  const [urgent, setUrgent] = useState(false);
  const [reason, setReason] = useState('');
  const book = useOperation('book_appointment');
  const slots = useOpenSessions(arrival === 'later' ? doctorId : null, date);

  const when = arrival === 'now' ? ({ kind: 'now' } as const) : slot;
  const submit = () =>
    book.mutate(
      { id, patientId: patient.id, doctorId, when, reason: reason.trim() || null, urgent },
      {
        onSuccess: () => router.replace({ pathname: '/appointments/[id]', params: { id } }),
        // The time may just have gone to someone else, so it has to be picked again.
        onError: (error) => isConflict(error) && setSlot(null),
      },
    );

  return (
    <>
      <List>
        <Row
          leading={<Avatar name={patient.fullName} />}
          title={patient.fullName}
          detail={describePerson(patient)}
          trailing={<Button label="Change" kind="soft" compact onPress={onChangePatient} />}
        />
      </List>
      <Choice
        label="Doctor"
        options={doctors.map((doctor) => ({ value: doctor.id, label: doctor.name }))}
        selected={doctorId ? [doctorId] : []}
        onToggle={(chosen) => {
          setDoctorId(chosen);
          setSlot(null);
        }}
      />
      <Choice label="When do they come?" options={ARRIVALS} selected={[arrival]} onToggle={setArrival} />
      <Choice
        label="Is it an emergency?"
        options={YES_NO}
        selected={[urgent ? 'yes' : 'no']}
        onToggle={(answer) => setUrgent(answer === 'yes')}
      />
      {arrival === 'later' && doctorId && (
        <SlotPicker
          slots={slots}
          date={date}
          today={today}
          value={slot}
          urgent={urgent}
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
      <ErrorNote error={book.error} />
      <Button
        label={arrival === 'now' ? 'Add to waiting' : 'Book visit'}
        busy={book.isPending}
        disabled={!doctorId || !when}
        onPress={submit}
      />
    </>
  );
}

/** The first of the preferred people who is a doctor here, or the only doctor. */
function firstDoctor(doctors: Doctor[], preferred: (string | undefined)[]): string | null {
  const match = preferred.find((id) => doctors.some((doctor) => doctor.id === id));
  return match ?? (doctors.length === 1 ? doctors[0]!.id : null);
}
