// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import { useQuery } from '@tanstack/react-query';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { describeProgress, nameTreatment, TREATMENT_STATUS } from '@/clinical/describe';
import { PastVisitRows } from '@/my/past-visit-rows';
import { PrescriptionRows } from '@/my/prescription-rows';
import { myRecord } from '@/my/queries';
import type { MyRecord } from '@/my/types';
import { Chip } from '@/ui/chip';
import { Pending } from '@/ui/feedback';
import { Row } from '@/ui/list';
import { Screen } from '@/ui/screen';
import { Section } from '@/ui/section';

/** What the clinic did for one person, for them to read. */
export default function CareScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { data, error, refetch } = useQuery(myRecord(id));
  return (
    <Screen back title="Treatments and visits" onRefresh={refetch}>
      {data ? <Care personId={id} record={data} /> : <Pending error={error} onRetry={() => void refetch()} />}
    </Screen>
  );
}

function Care({ personId, record }: { personId: string; record: MyRecord }) {
  const router = useRouter();
  const { today, treatments, prescriptions, visits } = record;
  return (
    <>
      <Section title="Treatments" isEmpty={treatments.length === 0}>
        {treatments.map((treatment) => (
          <Row
            key={treatment.id}
            title={nameTreatment(treatment)}
            detail={describeProgress(treatment)}
            trailing={
              <Chip
                label={TREATMENT_STATUS[treatment.status]}
                tone={treatment.status === 'active' ? 'highlight' : 'neutral'}
              />
            }
            onPress={() =>
              router.push({
                pathname: '/my/people/[id]/treatments/[treatmentId]',
                params: { id: personId, treatmentId: treatment.id },
              })
            }
          />
        ))}
      </Section>
      <Section title="Prescriptions" isEmpty={prescriptions.length === 0}>
        <PrescriptionRows personId={personId} prescriptions={prescriptions} today={today} />
      </Section>
      <Section title="Past visits" isEmpty={visits.length === 0}>
        <PastVisitRows personId={personId} visits={visits} today={today} />
      </Section>
    </>
  );
}
