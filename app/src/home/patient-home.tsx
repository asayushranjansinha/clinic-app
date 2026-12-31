// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import { formatPhone } from '@clinic/shared';
import { useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { CalendarPlus, Phone, UserPlus } from 'lucide-react-native';
import { Linking, StyleSheet, View } from 'react-native';
import { useClinic } from '@/api/queries';
import { splitVisits } from '@/my/describe';
import { useMyPeople, useMyVisits } from '@/my/queries';
import { ToDo } from '@/my/to-do';
import { VisitCard } from '@/my/visit-card';
import { VisitRows } from '@/my/visit-rows';
import { TurnOnNotifications } from '@/notifications/notification-rows';
import { Button } from '@/ui/button';
import { Pending } from '@/ui/feedback';
import { List, Row } from '@/ui/list';
import { Screen } from '@/ui/screen';
import { Text } from '@/ui/text';
import { space } from '@/ui/theme';
import { ClinicCard } from './clinic-card';
import { Greeting } from './greeting';

/** The next visit, and the way to book another. */
export function PatientHome() {
  const router = useRouter();
  const people = useMyPeople();
  const mine = useMyVisits();
  const clinic = useClinic().data;
  const queries = useQueryClient();
  // The list of things to do loads its own data.
  const refresh = () => queries.refetchQueries({ type: 'active' });

  if (!people.data || !mine.data) {
    return (
      <Screen title="Your visits" softTitle="in one place">
        <Pending error={people.error ?? mine.error} onRetry={() => void refresh()} />
      </Screen>
    );
  }

  const { today, visits } = mine.data;
  const { coming } = splitVisits(visits, today);
  const [next, ...later] = coming;
  const self = people.data.find(({ relation }) => relation === 'self');
  const isNew = people.data.length === 0;
  const showPerson = people.data.length > 1;
  return (
    <Screen
      {...(self && { header: <Greeting name={self.fullName} /> })}
      title="Your visits"
      softTitle="in one place"
      onRefresh={refresh}
    >
      {next ? (
        <VisitCard visit={next} today={today} showPerson={showPerson}>
          <Button
            compact
            kind="accent"
            label="Open visit"
            onPress={() => router.push({ pathname: '/my/visits/[id]', params: { id: next.id } })}
          />
        </VisitCard>
      ) : (
        <ClinicCard
          canCall
          label="Next visit"
          title="No visit booked"
          detail={isNew ? 'First tell us who the visit is for. Then pick a doctor and a time.' : 'Pick a doctor and a time that suits you.'}
        />
      )}
      {isNew ? (
        <Button label="Add who the visit is for" icon={UserPlus} onPress={() => router.push('/my/people/new')} />
      ) : (
        <Button label="Book a visit" icon={CalendarPlus} onPress={() => router.push('/my/book')} />
      )}
      {!isNew && <TurnOnNotifications detail="Hear when your visit changes or your turn is near" />}
      <ToDo people={people.data} coming={coming} />
      {later.length > 0 && (
        <View style={styles.section}>
          <Text variant="heading">Also coming up</Text>
          <VisitRows visits={later} today={today} showPerson={showPerson} />
        </View>
      )}
      {next && clinic && (
        <List>
          <Row
            icon={Phone}
            title="Call the clinic"
            detail={formatPhone(clinic.phone)}
            onPress={() => void Linking.openURL(`tel:${clinic.phone}`)}
          />
        </List>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({ section: { gap: space.md } });
