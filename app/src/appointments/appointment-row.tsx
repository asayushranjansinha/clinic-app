// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import { isOpen, nextStatuses } from '@clinic/shared';
import { useRouter } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';
import { useOperation } from '@/api/queries';
import type { Appointment } from '@/api/types';
import { Button } from '@/ui/button';
import { ErrorNote } from '@/ui/feedback';
import { Text } from '@/ui/text';
import { colors, radius, space } from '@/ui/theme';
import { describePlace, describeStep, USUAL_NEXT } from './describe';

interface AppointmentRowProps {
  appointment: Appointment;
  today: string;
  /** Left out when the list is about one doctor. */
  showDoctor: boolean;
}

/** One visit in the day's list. Opens the visit, and offers its usual next step without opening it. */
export function AppointmentRow({ appointment, today, showDoctor }: AppointmentRowProps) {
  const router = useRouter();
  const move = useOperation('set_appointment_status');
  const { id, version, status, patient, doctor, reason, urgent, unconfirmed } = appointment;
  const next = USUAL_NEXT[status];
  const canStep = next !== undefined && nextStatuses(appointment, today).includes(next);
  const detail = [describePlace(appointment), showDoctor && doctor.name, reason, unconfirmed && 'Not confirmed yet'].filter(Boolean).join(' · ');
  return (
    <View style={styles.wrap}>
      <View style={styles.row}>
        <Pressable
          accessibilityRole="button"
          onPress={() => router.push({ pathname: '/appointments/[id]', params: { id } })}
          style={({ pressed }) => [styles.words, pressed && styles.pressed]}
        >
          <Text variant="label">{patient.fullName}</Text>
          <Text variant="caption" color={colors.muted}>{detail}</Text>
          {urgent && isOpen(status) && (
            <View style={styles.urgent}>
              <Text variant="caption" color={colors.danger}>Emergency</Text>
            </View>
          )}
        </Pressable>
        {canStep && (
          <Button
            label={describeStep(status, next)}
            kind={next === 'done' ? 'accent' : 'soft'}
            compact
            busy={move.isPending}
            onPress={() => move.mutate({ id, version, status: next })}
          />
        )}
      </View>
      <ErrorNote error={move.error} />
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { paddingHorizontal: space.lg, paddingVertical: space.sm, gap: space.sm },
  row: { minHeight: 46, flexDirection: 'row', alignItems: 'center', gap: space.md },
  words: { flex: 1, minHeight: 46, justifyContent: 'center', gap: 2 },
  pressed: { opacity: 0.55 },
  urgent: {
    alignSelf: 'flex-start',
    marginTop: space.xs,
    paddingHorizontal: space.sm,
    paddingVertical: 2,
    borderRadius: radius.pill,
    backgroundColor: colors.dangerSoft,
  },
});
