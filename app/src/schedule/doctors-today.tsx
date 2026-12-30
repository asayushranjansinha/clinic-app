// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import { useRouter } from 'expo-router';
import { StyleSheet, View } from 'react-native';
import { useDoctors } from '@/api/queries';
import { Avatar } from '@/ui/avatar';
import { Pending } from '@/ui/feedback';
import { List, Row } from '@/ui/list';
import { Text } from '@/ui/text';
import { space } from '@/ui/theme';
import { describeToday } from './describe';

/** Who is in today and when. Each doctor opens their hours and time off. */
export function DoctorsToday() {
  const router = useRouter();
  const { data, error, refetch } = useDoctors();
  if (data?.doctors.length === 0) return null;
  return (
    <View style={styles.section}>
      <Text variant="heading">Doctors today</Text>
      {data ? (
        <List>
          {data.doctors.map((doctor) => (
            <Row
              key={doctor.id}
              leading={<Avatar name={doctor.name} />}
              title={doctor.name}
              detail={describeToday(doctor, data.today).summary}
              onPress={() => router.push({ pathname: '/doctors/[id]', params: { id: doctor.id } })}
            />
          ))}
        </List>
      ) : (
        <Pending error={error} onRetry={() => void refetch()} />
      )}
    </View>
  );
}

const styles = StyleSheet.create({ section: { gap: space.md } });
