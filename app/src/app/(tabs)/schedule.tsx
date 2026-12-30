// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import { useRouter } from 'expo-router';
import { CalendarPlus, UserPlus } from 'lucide-react-native';
import { useState } from 'react';
import { RefreshControl, StyleSheet, View } from 'react-native';
import { useDay, useDoctors } from '@/api/queries';
import { DayBar } from '@/appointments/day-bar';
import { DayList } from '@/appointments/day-list';
import { useSession } from '@/session/use-session';
import { Button } from '@/ui/button';
import { FilterBar } from '@/ui/choice';
import { NotSaved, Pending } from '@/ui/feedback';
import { Screen } from '@/ui/screen';
import { Text } from '@/ui/text';
import { colors, space } from '@/ui/theme';

const EVERYONE = 'everyone';

/** The clinic's day: who is inside, who is waiting and who is still to come. */
export default function Schedule() {
  const router = useRouter();
  const user = useSession()?.user;
  // Someone who is only a doctor starts with their own patients. The desk sees everyone.
  const onlyDoctor = user?.isDoctor && !user.isReception && !user.isOwner;
  const [doctorId, setDoctorId] = useState(onlyDoctor ? user.id : EVERYONE);
  // Kept empty for today, so the page moves on by itself after midnight.
  const [chosenDate, setChosenDate] = useState<string | null>(null);
  const { data, error, refetch } = useDay(chosenDate);
  const doctors = useDoctors().data?.doctors ?? [];
  const [refreshing, setRefreshing] = useState(false);

  const refresh = async () => {
    setRefreshing(true);
    await refetch();
    setRefreshing(false);
  };
  const shown = data?.appointments.filter(({ doctor }) => doctorId === EVERYONE || doctor.id === doctorId);
  const params = { ...(doctorId !== EVERYONE && { doctorId }), ...(chosenDate && { date: chosenDate }) };

  return (
    <Screen
      title="Visits"
      softTitle="who is next"
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void refresh()} />}
    >
      {data && (
        <DayBar
          date={data.date}
          today={data.today}
          onChange={(date) => setChosenDate(date === data.today ? null : date)}
        />
      )}
      <View style={styles.actions}>
        <Button
          label="Book"
          icon={CalendarPlus}
          style={styles.action}
          onPress={() => router.push({ pathname: '/appointments/new', params })}
        />
        <Button
          label="Here now"
          kind="soft"
          icon={UserPlus}
          style={styles.action}
          onPress={() => router.push({ pathname: '/appointments/new', params: { ...params, here: '1' } })}
        />
      </View>
      {doctors.length > 1 && (
        <FilterBar
          label="Doctor"
          options={[
            { value: EVERYONE, label: 'Everyone' },
            ...doctors.map((doctor) => ({ value: doctor.id, label: doctor.name })),
          ]}
          selected={doctorId}
          onSelect={setDoctorId}
        />
      )}
      {data?.incomplete && <NotSaved what="Visits on this day are" />}
      {data && shown ? (
        shown.length > 0 ? (
          <DayList appointments={shown} today={data.today} showDoctor={doctorId === EVERYONE} />
        ) : (
          !data.incomplete && <Text color={colors.muted}>No visits on this day yet.</Text>
        )
      ) : (
        <Pending error={error} onRetry={() => void refetch()} />
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  actions: { flexDirection: 'row', gap: space.md },
  action: { flex: 1 },
});
