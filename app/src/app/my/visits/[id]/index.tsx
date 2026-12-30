// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import { canMove, formatPhone } from '@clinic/shared';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { ClipboardList, Clock, Phone } from 'lucide-react-native';
import { Alert, Linking } from 'react-native';
import { useClinic } from '@/api/queries';
import { isComing } from '@/my/describe';
import { useMyChange, useMyVisits } from '@/my/queries';
import type { MyVisit } from '@/my/types';
import { VisitCard } from '@/my/visit-card';
import { Avatar } from '@/ui/avatar';
import { Button } from '@/ui/button';
import { ErrorNote, Pending } from '@/ui/feedback';
import { List, Row } from '@/ui/list';
import { Screen } from '@/ui/screen';
import { Text } from '@/ui/text';
import { colors } from '@/ui/theme';

/** One visit, and the way to move or cancel it. */
export default function MyVisitScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { data, error, refetch } = useMyVisits();
  const visit = data?.visits.find((one) => one.id === id);
  return (
    <Screen back title="Visit" onRefresh={refetch}>
      {!data && <Pending error={error} onRetry={() => void refetch()} />}
      {data && !visit && <Text color={colors.muted}>We could not find this visit.</Text>}
      {data && visit && <Details visit={visit} today={data.today} noticeHours={data.noticeHours} />}
    </Screen>
  );
}

function Details({ visit, today, noticeHours }: { visit: MyVisit; today: string; noticeHours: number }) {
  const router = useRouter();
  const clinic = useClinic().data;
  const cancel = useMyChange<{ id: string; version: number }>('cancel_visit');
  const { id, version, person, reason, status, canChange } = visit;
  const isTooLate = isComing(visit, today) && canMove(status) && !canChange;

  const confirmCancel = () =>
    Alert.alert('Cancel this visit?', 'Your place goes to someone else. You can book again at any time.', [
      { text: 'Keep it', style: 'cancel' },
      { text: 'Cancel visit', style: 'destructive', onPress: () => cancel.mutate({ id, version }) },
    ]);

  return (
    <>
      <VisitCard visit={visit} today={today} />
      {status === 'requested' && isComing(visit, today) && (
        <Text color={colors.muted}>
          The clinic has your request and keeps this time for you. You will see here when it is confirmed.
        </Text>
      )}
      <List>
        <Row
          leading={<Avatar name={person.fullName} />}
          title={person.fullName}
          onPress={() => router.push({ pathname: '/my/people/[id]', params: { id: person.id } })}
        />
        {reason && <Row icon={ClipboardList} title={reason} detail="Reason" />}
        {isTooLate && (
          <Row
            icon={Clock}
            title="Please call to change it"
            detail={
              noticeHours === 0
                ? 'The time of this visit has come.'
                : `Visits can be changed here until ${noticeHours === 1 ? '1 hour' : `${noticeHours} hours`} before.`
            }
          />
        )}
        {clinic && (
          <Row
            icon={Phone}
            title="Call the clinic"
            detail={formatPhone(clinic.phone)}
            onPress={() => void Linking.openURL(`tel:${clinic.phone}`)}
          />
        )}
      </List>
      <ErrorNote error={cancel.error} />
      {canChange && (
        <>
          <Button
            label="Move to another time"
            kind="soft"
            disabled={cancel.isPending}
            onPress={() => router.push({ pathname: '/my/visits/[id]/move', params: { id } })}
          />
          <Button label="Cancel visit" kind="danger" busy={cancel.isPending} onPress={confirmCancel} />
        </>
      )}
    </>
  );
}
