// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import { formatMoney } from '@clinic/shared';
import { useQuery } from '@tanstack/react-query';
import { useLocalSearchParams } from 'expo-router';
import { Alert } from 'react-native';
import { nameTreatment } from '@/clinical/describe';
import { TreatmentFacts } from '@/clinical/treatment-facts';
import { PastVisitRows } from '@/my/past-visit-rows';
import { myRecord, useMyChange } from '@/my/queries';
import type { MyTreatment } from '@/my/types';
import { Button } from '@/ui/button';
import { ErrorNote, Pending } from '@/ui/feedback';
import { Screen } from '@/ui/screen';
import { Section } from '@/ui/section';
import { Text } from '@/ui/text';
import { colors } from '@/ui/theme';

/** One treatment: the plan and its price to agree to, and then how far it has come. */
export default function MyTreatmentScreen() {
  const { id, treatmentId } = useLocalSearchParams<{ id: string; treatmentId: string }>();
  const { data, error, refetch } = useQuery(myRecord(id));
  const treatment = data?.treatments.find((one) => one.id === treatmentId);
  const visits = data?.visits.filter(({ work }) => work.some((one) => one.treatmentId === treatmentId)) ?? [];
  return (
    <Screen back title="Treatment" onRefresh={refetch}>
      {!data && <Pending error={error} onRetry={() => void refetch()} />}
      {data && !treatment && <Text color={colors.muted}>This treatment is no longer planned.</Text>}
      {data && treatment && (
        <>
          <TreatmentFacts treatment={treatment} today={data.today} />
          {treatment.status === 'proposed' ? (
            <Accept treatment={treatment} />
          ) : (
            <Section title="Visits" isEmpty={visits.length === 0}>
              <PastVisitRows personId={id} visits={visits} today={data.today} />
            </Section>
          )}
        </>
      )}
    </Screen>
  );
}

function Accept({ treatment }: { treatment: MyTreatment }) {
  const accept = useMyChange<{ id: string; version: number; price: number }>('accept_estimate');
  const { id, version, price } = treatment;
  const confirm = () =>
    Alert.alert('Agree to this treatment?', `${nameTreatment(treatment)} for ${formatMoney(price)}.`, [
      { text: 'Not yet', style: 'cancel' },
      { text: 'I agree', onPress: () => accept.mutate({ id, version, price }) },
    ]);
  return (
    <>
      <Text color={colors.muted}>
        The doctor suggests this treatment. Nothing starts until you agree. If anything is unclear, call the clinic first.
      </Text>
      <ErrorNote error={accept.error} />
      <Button label="Agree to this plan" busy={accept.isPending} onPress={confirm} />
    </>
  );
}
