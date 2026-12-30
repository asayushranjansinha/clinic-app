// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import { Screen } from '@/ui/screen';
import { ClinicCard } from './clinic-card';

export function PatientHome() {
  return (
    <Screen title="Your visits" softTitle="in one place">
      <ClinicCard
        canCall
        label="Next visit"
        title="No visit booked"
        detail="Call the clinic to book. Your next visit will appear here."
      />
    </Screen>
  );
}
