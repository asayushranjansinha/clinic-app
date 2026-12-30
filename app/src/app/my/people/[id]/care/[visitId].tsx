// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import { formatReading, READINGS } from '@clinic/shared';
import { useQuery } from '@tanstack/react-query';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { CalendarClock, CalendarPlus, MessageSquareText, Stethoscope } from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';
import { READING_NAMES } from '@/clinical/describe';
import { Findings } from '@/clinical/findings';
import { PrescriptionRows } from '@/my/prescription-rows';
import { myRecord } from '@/my/queries';
import type { MyRecord, PastVisit } from '@/my/types';
import { Button } from '@/ui/button';
import { Pending } from '@/ui/feedback';
import { formatDate, formatFullDate } from '@/ui/format';
import { List, Row } from '@/ui/list';
import { Screen } from '@/ui/screen';
import { Section } from '@/ui/section';
import { Text } from '@/ui/text';
import { colors, space } from '@/ui/theme';

/** One past visit: what was done and what the doctor advised. */
export default function PastVisitScreen() {
  const { id, visitId } = useLocalSearchParams<{ id: string; visitId: string }>();
  const { data, error, refetch } = useQuery(myRecord(id));
  const visit = data?.visits.find((one) => one.id === visitId);
  return (
    <Screen back title="Past visit" onRefresh={refetch}>
      {!data && <Pending error={error} onRetry={() => void refetch()} />}
      {data && !visit && <Text color={colors.muted}>We could not find this visit.</Text>}
      {data && visit && <Details personId={id} visit={visit} record={data} />}
    </Screen>
  );
}

function Details({ personId, visit, record }: { personId: string; visit: PastVisit; record: MyRecord }) {
  const router = useRouter();
  const { date, doctor, work, patientSummary, returnBy } = visit;
  const { today } = record;
  const readings = READING_NAMES.flatMap((name) => {
    const value = formatReading(name, visit.readings);
    return value === null ? [] : [{ key: name, label: READINGS[name].label, value }];
  });
  const prescriptions = record.prescriptions.filter((one) => one.visitId === visit.id);
  const isPlain = !work.length && !readings.length && !patientSummary && !returnBy && !prescriptions.length;
  return (
    <>
      <View style={styles.head}>
        <Text variant="title">{formatFullDate(date)}</Text>
        <Text color={colors.muted}>{doctor.name}</Text>
      </View>
      {(patientSummary || returnBy) && (
        <List>
          {patientSummary && <Row icon={MessageSquareText} title={patientSummary} detail="Advice from the doctor" />}
          {returnBy && <Row icon={CalendarClock} title={`Come back by ${formatDate(returnBy, today)}`} />}
        </List>
      )}
      {work.length > 0 && (
        <Section title="Treatment">
          {work.map(({ treatmentId, title, sessionNo }) => (
            <Row
              key={treatmentId}
              icon={Stethoscope}
              title={`${title}, visit ${sessionNo}`}
              onPress={() =>
                router.push({ pathname: '/my/people/[id]/treatments/[treatmentId]', params: { id: personId, treatmentId } })
              }
            />
          ))}
        </Section>
      )}
      <Findings findings={readings} />
      {prescriptions.length > 0 && (
        <Section title="Prescription">
          <PrescriptionRows personId={personId} prescriptions={prescriptions} today={today} />
        </Section>
      )}
      {isPlain && <Text color={colors.muted}>The doctor has not added advice for this visit.</Text>}
      <Button
        label="Book a visit"
        kind="soft"
        icon={CalendarPlus}
        onPress={() => router.push({ pathname: '/my/book', params: { personId } })}
      />
    </>
  );
}

const styles = StyleSheet.create({ head: { gap: space.xs } });
