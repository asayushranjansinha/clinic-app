// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { isConflict } from '@/api/client';
import { useAppointment, useDoctors, useOpenSessions, useOperation } from '@/api/queries';
import type { Appointment, Doctor, Slot } from '@/api/types';
import { SlotPicker } from '@/appointments/slot-picker';
import { Button } from '@/ui/button';
import { Choice } from '@/ui/choice';
import { ErrorNote, Pending } from '@/ui/feedback';
import { Screen } from '@/ui/screen';

export default function MoveAppointment() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const visit = useAppointment(id);
  const doctors = useDoctors();
  const retry = () => void Promise.all([visit.refetch(), doctors.refetch()]);
  return (
    <Screen back title="Move visit">
      {visit.data && doctors.data ? (
        <MoveForm appointment={visit.data.appointment} doctors={doctors.data.doctors} today={doctors.data.today} />
      ) : (
        <Pending error={visit.error ?? doctors.error} onRetry={retry} />
      )}
    </Screen>
  );
}

interface MoveFormProps {
  appointment: Appointment;
  doctors: Doctor[];
  today: string;
}

function MoveForm({ appointment, doctors, today }: MoveFormProps) {
  const router = useRouter();
  // Empty when their doctor has left the clinic, so another has to be chosen.
  const [doctorId, setDoctorId] = useState(
    doctors.some(({ id }) => id === appointment.doctor.id) ? appointment.doctor.id : null,
  );
  const [date, setDate] = useState(appointment.date > today ? appointment.date : today);
  const [slot, setSlot] = useState<Slot | null>(null);
  const move = useOperation('move_appointment');
  const slots = useOpenSessions(doctorId, date);
  const submit = () =>
    move.mutate(
      { id: appointment.id, version: appointment.version, doctorId, when: slot },
      {
        onSuccess: () => router.back(),
        onError: (error) => isConflict(error) && setSlot(null),
      },
    );
  return (
    <>
      <Choice
        label="Doctor"
        options={doctors.map((doctor) => ({ value: doctor.id, label: doctor.name }))}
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
          value={slot}
          onDate={(day) => {
            setDate(day);
            setSlot(null);
          }}
          onChange={setSlot}
        />
      )}
      <ErrorNote error={move.error} />
      <Button label="Move visit" busy={move.isPending} disabled={!slot} onPress={submit} />
    </>
  );
}
