// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { useDoctors, usePatient } from '@/api/queries';
import { BookingForm } from '@/appointments/booking-form';
import { PatientChooser } from '@/appointments/patient-chooser';
import { Pending } from '@/ui/feedback';
import { Screen } from '@/ui/screen';

/** Books a visit, or adds someone who is here now. Opened from a patient, that patient is chosen already. */
export default function NewAppointment() {
  const start = useLocalSearchParams<{ patientId?: string; doctorId?: string; date?: string; here?: string }>();
  const [patientId, setPatientId] = useState(start.patientId ?? null);
  return (
    <Screen back title={start.here ? 'Add a patient' : 'Book a visit'}>
      {patientId ? (
        <Details
          patientId={patientId}
          start={{ doctorId: start.doctorId, date: start.date, hereNow: start.here !== undefined }}
          onChangePatient={() => setPatientId(null)}
        />
      ) : (
        <PatientChooser onChoose={({ id }) => setPatientId(id)} />
      )}
    </Screen>
  );
}

interface DetailsProps {
  patientId: string;
  start: { doctorId: string | undefined; date: string | undefined; hereNow: boolean };
  onChangePatient: () => void;
}

function Details({ patientId, start, onChangePatient }: DetailsProps) {
  const patient = usePatient(patientId);
  const doctors = useDoctors();
  if (!patient.data || !doctors.data) {
    const retry = () => void Promise.all([patient.refetch(), doctors.refetch()]);
    return <Pending error={patient.error ?? doctors.error} onRetry={retry} />;
  }
  return (
    <BookingForm
      patient={patient.data.patient}
      doctors={doctors.data.doctors}
      today={doctors.data.today}
      start={start}
      onChangePatient={onChangePatient}
    />
  );
}
