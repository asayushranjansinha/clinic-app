// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import { formatPhone, formatTime } from '@clinic/shared';
import { useRouter } from 'expo-router';
import { StyleSheet, View } from 'react-native';
import { RELATION_TO_CALLER } from '@/access/relations';
import { useDoctors, useRequests } from '@/api/queries';
import { Avatar } from '@/ui/avatar';
import { Pending } from '@/ui/feedback';
import { formatDate } from '@/ui/format';
import { List, Row } from '@/ui/list';
import { Screen } from '@/ui/screen';
import { Text } from '@/ui/text';
import { colors, space } from '@/ui/theme';

/** What people asked for in the app. Each row opens the page where it is answered. */
export default function RequestsScreen() {
  const router = useRouter();
  const { data, error, refetch } = useRequests();
  const today = useDoctors().data?.today;
  return (
    <Screen back title="From the app" onRefresh={refetch}>
      {!data && <Pending error={error} onRetry={() => void refetch()} />}
      {data && data.visits.length + data.people.length === 0 && (
        <Text color={colors.muted}>Everything is answered. New requests from the app will show up here.</Text>
      )}
      {data && data.visits.length > 0 && (
        <View style={styles.section}>
          <Text variant="heading">Visits to confirm</Text>
          <List>
            {data.visits.map(({ id, date, startsAt, tokenNo, patientName, doctorName }) => (
              <Row
                key={id}
                leading={<Avatar name={patientName} />}
                title={patientName}
                detail={`${formatDate(date, today ?? date)}, ${tokenNo === null ? formatTime(startsAt) : `Token ${tokenNo}`} · ${doctorName}`}
                onPress={() => router.push({ pathname: '/appointments/[id]', params: { id } })}
              />
            ))}
          </List>
        </View>
      )}
      {data && data.people.length > 0 && (
        <View style={styles.section}>
          <Text variant="heading">New people to check</Text>
          <Text color={colors.muted}>Do this when they are at the desk, so records open only to the right person.</Text>
          <List>
            {data.people.map(({ patient, phone, relation }) => (
              <Row
                key={patient.id}
                leading={<Avatar name={patient.fullName} />}
                title={patient.fullName}
                detail={`${formatPhone(phone)} · ${RELATION_TO_CALLER[relation]}`}
                onPress={() => router.push({ pathname: '/patients/[id]/access', params: { id: patient.id } })}
              />
            ))}
          </List>
        </View>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({ section: { gap: space.md } });
