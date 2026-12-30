// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import { Alert } from 'react-native';

/** The answer to any change that can shorten a doctor's day. */
export interface HoursResult {
  /** Coming visits the doctor will no longer be there for. */
  outsideHours: number;
}

/** Nobody is moved or cancelled automatically, so staff must know there are patients to call. */
export function tellOutsideHours(doctorName: string, count: number): void {
  if (count === 0) return;
  Alert.alert(
    count === 1 ? '1 patient to call' : `${count} patients to call`,
    `They are booked when ${doctorName} will not be there. Open Visits to move or cancel ${count === 1 ? 'it' : 'them'}.`,
  );
}
