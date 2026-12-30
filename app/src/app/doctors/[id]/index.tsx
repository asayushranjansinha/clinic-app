// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import { groupHours, specialtyName } from '@clinic/shared';
import { useRouter } from 'expo-router';
import { Clock, Plus, Ticket } from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';
import type { Doctor } from '@/api/types';
import { DelayChoice } from '@/schedule/delay-choice';
import { describeDays, describeHours, describeToday } from '@/schedule/describe';
import { DoctorPage } from '@/schedule/doctor-page';
import { TimeOffList } from '@/schedule/time-off-list';
import { Button } from '@/ui/button';
import { List, Row } from '@/ui/list';
import { ProfileHead } from '@/ui/profile-head';
import { Text } from '@/ui/text';
import { colors, space } from '@/ui/theme';

export default function DoctorScreen() {
  return (
    <DoctorPage title="Doctor">
      {(doctor, today) => {
        const { working, summary } = describeToday(doctor, today);
        return (
          <>
            <ProfileHead
              name={doctor.name}
              detail={specialtyName(doctor.specialty)}
              status={working ? 'Working today' : summary}
              active={working}
            />
            <DelayChoice doctor={doctor} today={today} />
            <WeeklyHours doctor={doctor} />
            <UpcomingTimeOff doctor={doctor} />
          </>
        );
      }}
    </DoctorPage>
  );
}

function WeeklyHours({ doctor }: { doctor: Doctor }) {
  const router = useRouter();
  const open = (days?: string) =>
    router.push({ pathname: '/doctors/[id]/hours', params: { id: doctor.id, ...(days && { days }) } });
  const groups = groupHours(doctor.hours);
  return (
    <View style={styles.section}>
      <Text variant="heading">Weekly hours</Text>
      {groups.length > 0 ? (
        <List>
          {groups.map((group) => {
            const ids = group.days.map(({ id }) => id).join();
            return (
              <Row
                key={ids}
                icon={group.bookingMode === 'token' ? Ticket : Clock}
                title={describeDays(group)}
                detail={describeHours(group)}
                onPress={() => open(ids)}
              />
            );
          })}
        </List>
      ) : (
        <Text color={colors.muted}>Patients can be booked once the working hours are added.</Text>
      )}
      <Button label="Add hours" kind="soft" icon={Plus} onPress={() => open()} />
    </View>
  );
}

function UpcomingTimeOff({ doctor }: { doctor: Doctor }) {
  const router = useRouter();
  return (
    <View style={styles.section}>
      <Text variant="heading">Time off</Text>
      {doctor.timeOff.length > 0 ? (
        <TimeOffList timeOff={doctor.timeOff} />
      ) : (
        <Text color={colors.muted}>None planned.</Text>
      )}
      <Button
        label="Add time off"
        kind="soft"
        icon={Plus}
        onPress={() => router.push({ pathname: '/doctors/[id]/time-off', params: { id: doctor.id } })}
      />
    </View>
  );
}

const styles = StyleSheet.create({ section: { gap: space.md } });
