// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import { useRouter } from 'expo-router';
import { CalendarClock, CalendarPlus, Lock, MessageSquareText, Pencil, Stethoscope } from 'lucide-react-native';
import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import type { Visit } from '@/api/types';
import { useSession } from '@/session/use-session';
import { Button } from '@/ui/button';
import { Chip } from '@/ui/chip';
import { formatDate, formatFullDate } from '@/ui/format';
import { List, Row } from '@/ui/list';
import { Text } from '@/ui/text';
import { colors, radius, space } from '@/ui/theme';
import { filledIn } from './describe';

interface VisitNotesProps {
  visit: Visit;
  today: string;
  /** What else belongs to the visit, shown between the notes and the next steps. */
  children?: ReactNode;
}

/** One visit as it was recorded, for reading. */
export function VisitNotes({ visit, today, children }: VisitNotesProps) {
  const router = useRouter();
  const isMine = useSession()?.user.id === visit.doctor.id;
  const { patientId, patientSummary, notes, returnBy, work, finished } = visit;
  const findings = filledIn(visit);
  return (
    <>
      <View style={styles.head}>
        <Text variant="title">{formatFullDate(visit.date)}</Text>
        <Text color={colors.muted}>{visit.doctor.name}</Text>
        {!finished && <Chip label="Not finished" tone="neutral" />}
      </View>
      {work.length > 0 && (
        <List>
          {work.map(({ treatmentId, title, sessionNo, workDone }) => (
            <Row
              key={treatmentId}
              icon={Stethoscope}
              title={`${title}, visit ${sessionNo}`}
              {...(workDone && { detail: workDone })}
              onPress={() =>
                router.push({ pathname: '/patients/[id]/treatments/[treatmentId]', params: { id: patientId, treatmentId } })
              }
            />
          ))}
        </List>
      )}
      {findings.length > 0 && (
        <View style={styles.findings}>
          {findings.map(({ key, label, value }) => (
            <View key={key} accessible style={styles.finding}>
              <Text variant="caption" color={colors.muted}>{label}</Text>
              <Text variant="label">{value}</Text>
            </View>
          ))}
        </View>
      )}
      {(patientSummary || notes || returnBy) && (
        <List>
          {patientSummary && <Row icon={MessageSquareText} title={patientSummary} detail="Advice for the patient" />}
          {notes && <Row icon={Lock} title={notes} detail="Private, only doctors see this" />}
          {returnBy && <Row icon={CalendarClock} title={`Come back by ${formatDate(returnBy, today)}`} />}
        </List>
      )}
      {!work.length && !findings.length && !patientSummary && !notes && !returnBy && (
        <Text color={colors.muted}>Nothing was written down for this visit.</Text>
      )}
      {children}
      {finished && (
        <Button
          label="Book the next visit"
          icon={CalendarPlus}
          onPress={() =>
            router.push({
              pathname: '/appointments/new',
              params: { patientId, doctorId: visit.doctor.id, ...(returnBy && { date: returnBy }) },
            })
          }
        />
      )}
      {isMine && (
        <Button
          label={finished ? 'Correct these notes' : 'Continue writing'}
          kind={finished ? 'soft' : 'primary'}
          icon={Pencil}
          onPress={() =>
            router.push({ pathname: '/patients/[id]/visits/write', params: { id: patientId, visitId: visit.id } })
          }
        />
      )}
    </>
  );
}

const styles = StyleSheet.create({
  head: { gap: space.xs, alignItems: 'flex-start' },
  findings: { backgroundColor: colors.surface, borderRadius: radius.lg, padding: space.lg, gap: space.lg },
  finding: { gap: 2 },
});
