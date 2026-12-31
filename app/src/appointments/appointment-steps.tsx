// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import { type AppointmentStatus, canMove, nextStatuses } from '@clinic/shared';
import { useRouter } from 'expo-router';
import { Alert } from 'react-native';
import { useOperation } from '@/api/queries';
import type { Appointment } from '@/api/types';
import { Button } from '@/ui/button';
import { ErrorNote } from '@/ui/feedback';
import { describeStep, USUAL_NEXT } from './describe';

/** Everything that can be done with a visit now, the usual step first. */
export function AppointmentSteps({ appointment, today }: { appointment: Appointment; today: string }) {
  const router = useRouter();
  const step = useOperation<{ id: string; version: number; status: AppointmentStatus }>('set_appointment_status');
  const mark = useOperation('set_appointment_urgent');
  const { id, version, status, urgent, patient } = appointment;
  const busy = step.isPending || mark.isPending;
  const canBeUrgent = status === 'booked' || status === 'arrived';

  const go = (next: AppointmentStatus) => step.mutate({ id, version, status: next });
  const confirmCancel = () =>
    Alert.alert('Cancel this visit?', `${patient.fullName} will no longer be expected, and gets a WhatsApp message if they agreed to those. You can book a new visit later.`, [
      { text: 'Keep it', style: 'cancel' },
      { text: 'Cancel visit', style: 'destructive', onPress: () => go('cancelled') },
    ]);

  return (
    <>
      <ErrorNote error={step.error ?? mark.error} />
      {nextStatuses(appointment, today)
        .filter((next) => next !== 'cancelled')
        .map((next) => (
          <Button
            key={next}
            label={describeStep(status, next)}
            kind={next === USUAL_NEXT[status] ? 'primary' : 'soft'}
            busy={step.isPending && step.variables.status === next}
            disabled={busy}
            onPress={() => go(next)}
          />
        ))}
      {canMove(status) && (
        <Button
          label="Move to another time"
          kind="soft"
          disabled={busy}
          onPress={() => router.push({ pathname: '/appointments/[id]/move', params: { id } })}
        />
      )}
      {canBeUrgent && (
        <Button
          label={urgent ? 'Not an emergency' : 'Mark as emergency'}
          kind="soft"
          busy={mark.isPending}
          disabled={busy}
          onPress={() => mark.mutate({ id, version, urgent: !urgent })}
        />
      )}
      {nextStatuses(appointment, today).includes('cancelled') && (
        <Button label="Cancel visit" kind="danger" disabled={busy} onPress={confirmCancel} />
      )}
    </>
  );
}
