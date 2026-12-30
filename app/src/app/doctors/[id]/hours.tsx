// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import { useLocalSearchParams } from 'expo-router';
import { DoctorPage } from '@/schedule/doctor-page';
import { HoursForm } from '@/schedule/hours-form';

/** Adds hours, or changes the ones whose ids are listed in `days`. */
export default function HoursScreen() {
  const { days } = useLocalSearchParams<{ id: string; days?: string }>();
  const ids = days?.split(',') ?? [];
  return (
    <DoctorPage title={ids.length ? 'Change hours' : 'Add hours'}>
      {(doctor) => <HoursForm doctor={doctor} existing={doctor.hours.filter(({ id }) => ids.includes(id))} />}
    </DoctorPage>
  );
}
