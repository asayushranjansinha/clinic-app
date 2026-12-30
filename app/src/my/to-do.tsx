// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import { useQueries } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { ClipboardCheck, HeartPulse } from 'lucide-react-native';
import { nameTreatment } from '@/clinical/describe';
import { Row } from '@/ui/list';
import { Section } from '@/ui/section';
import { myHistory, myRecord } from './queries';
import type { Person } from './types';

/** What waits for the patient: a plan to agree to, or questions about their health. Shows nothing when all is done. */
export function ToDo({ people }: { people: Person[] }) {
  const router = useRouter();
  const records = useQueries({ queries: people.map(({ id, confirmed }) => ({ ...myRecord(id), enabled: confirmed })) });
  const histories = useQueries({ queries: people.map(({ id }) => myHistory(id)) });

  const estimates = people.flatMap((person, index) =>
    (records[index]?.data?.treatments ?? [])
      .filter(({ status }) => status === 'proposed')
      .map((treatment) => ({ person, treatment })),
  );
  const unanswered = people.filter((_, index) => histories[index]?.data?.answers === null);
  if (estimates.length + unanswered.length === 0) return null;
  return (
    <Section title="For you to do">
      {estimates.map(({ person, treatment }) => (
        <Row
          key={treatment.id}
          icon={ClipboardCheck}
          title={`Read the plan for ${nameTreatment(treatment)}`}
          detail={person.fullName}
          onPress={() =>
            router.push({
              pathname: '/my/people/[id]/treatments/[treatmentId]',
              params: { id: person.id, treatmentId: treatment.id },
            })
          }
        />
      ))}
      {unanswered.map((person) => (
        <Row
          key={person.id}
          icon={HeartPulse}
          title="Answer a few health questions"
          detail={person.fullName}
          onPress={() => router.push({ pathname: '/my/people/[id]/history', params: { id: person.id } })}
        />
      ))}
    </Section>
  );
}
