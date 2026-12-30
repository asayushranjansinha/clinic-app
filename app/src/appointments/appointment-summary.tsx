// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import { formatPhone, formatTime, isOpen } from '@clinic/shared';
import { useRouter } from 'expo-router';
import { ClipboardList, CloudOff, Phone, TriangleAlert } from 'lucide-react-native';
import { Linking, StyleSheet, View } from 'react-native';
import type { Appointment } from '@/api/types';
import { describePerson } from '@/patients/describe';
import { Avatar } from '@/ui/avatar';
import { HeroCard } from '@/ui/card';
import { Chip } from '@/ui/chip';
import { formatDate } from '@/ui/format';
import { List, Row } from '@/ui/list';
import { Text } from '@/ui/text';
import { colors, space } from '@/ui/theme';
import { describePlace, describeStatus } from './describe';

/** Who is coming, to whom and when. */
export function AppointmentSummary({ appointment, today }: { appointment: Appointment; today: string }) {
  const router = useRouter();
  const { patient, doctor, status, date, startsAt, endsAt, tokenNo, reason, urgent, unconfirmed } = appointment;
  const isLive = status === 'arrived' || status === 'with_doctor';
  const day = date === today ? 'Today' : formatDate(date, today);
  // A token has no time of its own, so the session it belongs to is shown.
  const session = tokenNo === null ? '' : `, ${formatTime(startsAt)} to ${formatTime(endsAt)}`;
  return (
    <>
      <HeroCard>
        <View style={styles.top}>
          <Text variant="caption" color={colors.onPrimaryMuted} style={styles.day}>{day}{session}</Text>
          <Chip label={describeStatus(appointment)} tone={isLive ? 'highlight' : 'neutral'} />
        </View>
        <View style={styles.words}>
          <Text variant="title" color={colors.onPrimary}>{describePlace(appointment)}</Text>
          <Text color={colors.onPrimaryMuted}>{doctor.name}</Text>
        </View>
      </HeroCard>
      <List>
        <Row
          leading={<Avatar name={patient.fullName} />}
          title={patient.fullName}
          detail={describePerson(patient) || 'Open patient'}
          onPress={() => router.push({ pathname: '/patients/[id]', params: { id: patient.id } })}
        />
        {unconfirmed && (
          <Row icon={CloudOff} title="Not confirmed yet" detail="It goes to the clinic when internet is back" />
        )}
        {urgent && isOpen(status) && <Row icon={TriangleAlert} tone="danger" title="Emergency" detail="Seen before the others" />}
        {patient.allergies.length > 0 && (
          <Row icon={TriangleAlert} tone="danger" title={`Allergic to ${patient.allergies.join(', ')}`} />
        )}
        {reason && <Row icon={ClipboardList} title={reason} detail="Reason" />}
        {patient.phone && (
          <Row
            icon={Phone}
            title={formatPhone(patient.phone)}
            detail="Tap to call"
            onPress={() => void Linking.openURL(`tel:${patient.phone}`)}
          />
        )}
      </List>
    </>
  );
}

const styles = StyleSheet.create({
  top: { minHeight: 30, flexDirection: 'row', alignItems: 'center', gap: space.md },
  day: { flex: 1 },
  words: { gap: space.xs },
});
