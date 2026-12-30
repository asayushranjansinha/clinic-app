// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import { type AppointmentStatus, compareInQueue } from '@clinic/shared';
import { StyleSheet, View } from 'react-native';
import type { Appointment } from '@/api/types';
import { List } from '@/ui/list';
import { Text } from '@/ui/text';
import { colors, space } from '@/ui/theme';
import { AppointmentRow } from './appointment-row';

/** In the order staff need them: who is inside, who is next, who is still to come. */
const SECTIONS: readonly { title: string; statuses: readonly AppointmentStatus[] }[] = [
  { title: 'With the doctor', statuses: ['with_doctor'] },
  { title: 'Waiting', statuses: ['arrived'] },
  { title: 'To confirm', statuses: ['requested'] },
  { title: 'Booked', statuses: ['booked'] },
  { title: 'Done', statuses: ['done'] },
  { title: 'Missed or cancelled', statuses: ['no_show', 'cancelled'] },
];

interface DayListProps {
  appointments: Appointment[];
  today: string;
  showDoctor: boolean;
}

export function DayList({ appointments, today, showDoctor }: DayListProps) {
  return SECTIONS.map(({ title, statuses }) => {
    const visits = appointments.filter(({ status }) => statuses.includes(status)).sort(compareInQueue);
    if (visits.length === 0) return null;
    return (
      <View key={title} style={styles.section}>
        <View style={styles.heading}>
          <Text variant="heading">{title}</Text>
          <Text variant="heading" color={colors.soft}>{visits.length}</Text>
        </View>
        <List>
          {visits.map((visit) => (
            <AppointmentRow key={visit.id} appointment={visit} today={today} showDoctor={showDoctor} />
          ))}
        </List>
      </View>
    );
  });
}

const styles = StyleSheet.create({
  section: { gap: space.md },
  heading: { flexDirection: 'row', gap: space.sm },
});
