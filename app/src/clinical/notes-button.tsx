// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import { useRouter } from 'expo-router';
import { NotebookPen } from 'lucide-react-native';
import { useRecord } from '@/api/queries';
import type { Appointment } from '@/api/types';
import { useSession } from '@/session/use-session';
import { Button } from '@/ui/button';
import { Pending } from '@/ui/feedback';

/** Takes a doctor from an appointment to its notes, to read them or to write them. */
export function NotesButton({ appointment, today }: { appointment: Appointment; today: string }) {
  const router = useRouter();
  const me = useSession()?.user.id;
  const { data, error, refetch } = useRecord(appointment.patient.id);
  const { id: appointmentId, status, date } = appointment;
  if (!data) return <Pending error={error} onRetry={() => void refetch()} />;

  const id = appointment.patient.id;
  const visit = data.visits.find((one) => one.appointmentId === appointmentId);
  if (visit && (visit.finished || visit.doctor.id !== me)) {
    const open = () => router.push({ pathname: '/patients/[id]/visits/[visitId]', params: { id, visitId: visit.id } });
    return <Button label="Read visit notes" kind="soft" icon={NotebookPen} onPress={open} />;
  }
  const isOver = status === 'cancelled' || status === 'no_show' || status === 'requested';
  if (!visit && (isOver || date > today)) return null;
  return (
    <Button
      label={visit ? 'Continue visit notes' : 'Write visit notes'}
      kind="accent"
      icon={NotebookPen}
      onPress={() => router.push({ pathname: '/patients/[id]/visits/write', params: { id, appointmentId } })}
    />
  );
}
