// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import { useRouter } from 'expo-router';
import { CalendarPlus } from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';
import { usePatientVisits } from '@/api/queries';
import { Button } from '@/ui/button';
import { Chip } from '@/ui/chip';
import { NotSaved, Pending } from '@/ui/feedback';
import { formatDate } from '@/ui/format';
import { List, Row } from '@/ui/list';
import { Text } from '@/ui/text';
import { colors, space } from '@/ui/theme';
import { describePlace, describeStatus } from './describe';

/** A patient's visits, the latest first, and the way to book another. */
export function PatientVisits({ patientId, canBook }: { patientId: string; canBook: boolean }) {
  const router = useRouter();
  const { data, error, refetch } = usePatientVisits(patientId);
  return (
    <View style={styles.section}>
      <Text variant="heading">Appointments</Text>
      {!data && <Pending error={error} onRetry={() => void refetch()} />}
      {data?.incomplete && <NotSaved what="Earlier visits are" />}
      {data?.appointments.length === 0 && !data.incomplete && <Text color={colors.muted}>None yet.</Text>}
      {data && data.appointments.length > 0 && (
        <List>
          {data.appointments.map((visit) => (
            <Row
              key={visit.id}
              title={`${formatDate(visit.date, data.today)}, ${describePlace(visit)}`}
              detail={[visit.doctor.name, visit.reason].filter(Boolean).join(' · ')}
              trailing={<Chip label={describeStatus(visit)} tone="neutral" />}
              onPress={() => router.push({ pathname: '/appointments/[id]', params: { id: visit.id } })}
            />
          ))}
        </List>
      )}
      {canBook && (
        <Button
          label="Book a visit"
          icon={CalendarPlus}
          onPress={() => router.push({ pathname: '/appointments/new', params: { patientId } })}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({ section: { gap: space.md } });
