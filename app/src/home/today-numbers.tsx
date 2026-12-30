// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import type { AppointmentStatus } from '@clinic/shared';
import { StyleSheet, View } from 'react-native';
import { useDay } from '@/api/queries';
import { Stat } from '@/ui/card';
import { space } from '@/ui/theme';

/** How the day is going, across all doctors. */
export function TodayNumbers() {
  const { data } = useDay(null);
  const count = (...statuses: AppointmentStatus[]) =>
    data ? data.appointments.filter(({ status }) => statuses.includes(status)).length : '–';
  return (
    <View style={styles.row}>
      <Stat label="To come" value={count('requested', 'booked')} />
      <Stat label="Here" value={count('arrived', 'with_doctor')} />
      <Stat label="Done" value={count('done')} />
    </View>
  );
}

const styles = StyleSheet.create({ row: { flexDirection: 'row', gap: space.sm } });
