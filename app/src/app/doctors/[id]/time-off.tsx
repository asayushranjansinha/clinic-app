// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import { DoctorPage } from '@/schedule/doctor-page';
import { TimeOffForm } from '@/schedule/time-off-form';

export default function TimeOffScreen() {
  return <DoctorPage title="Add time off">{(doctor, today) => <TimeOffForm doctor={doctor} today={today} />}</DoctorPage>;
}
