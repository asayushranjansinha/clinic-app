// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import { useQueries } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { CalendarPlus, ClipboardCheck, HeartPulse, NotebookPen } from 'lucide-react-native';
import { nameTreatment } from '@/clinical/describe';
import { formatDate } from '@/ui/format';
import { Row } from '@/ui/list';
import { Section } from '@/ui/section';
import { myHistory, myRecord } from './queries';
import { nextVisitDue, recentAdvice } from './reminders';
import type { MyVisit, Person } from './types';

/** What waits for the patient: a visit to book, a plan to agree to, questions to answer. Shows nothing when all is done. */
export function ToDo({ people, coming }: { people: Person[]; coming: MyVisit[] }) {
  const router = useRouter();
  const records = useQueries({ queries: people.map(({ id, confirmed }) => ({ ...myRecord(id), enabled: confirmed })) });
  const histories = useQueries({ queries: people.map(({ id }) => myHistory(id)) });

  const estimates = people.flatMap((person, index) =>
    (records[index]?.data?.treatments ?? [])
      .filter(({ status }) => status === 'proposed')
      .map((treatment) => ({ person, treatment })),
  );
  const unanswered = people.filter((_, index) => histories[index]?.data?.answers === null);
  const due = people.flatMap((person, index) => {
    const record = records[index]?.data;
    const next = record && nextVisitDue(record, coming.filter((visit) => visit.person.id === person.id));
    return next ? [{ person, next, today: record.today }] : [];
  });
  const advice = people.flatMap((person, index) => {
    const record = records[index]?.data;
    return record ? recentAdvice(record).map((visit) => ({ person, visit })) : [];
  });
  if (due.length + estimates.length + unanswered.length + advice.length === 0) return null;
  return (
    <Section title="For you to do">
      {due.map(({ person, next, today }) => (
        <Row
          key={`due-${person.id}`}
          icon={CalendarPlus}
          title={next.title ? `Book your next visit for ${next.title}` : 'Book your check-up'}
          detail={`${next.by < today ? 'Was due' : 'Due by'} ${formatDate(next.by, today)} · ${person.fullName}`}
          onPress={() => router.push({ pathname: '/my/book', params: { personId: person.id, doctorId: next.doctorId } })}
        />
      ))}
      {advice.map(({ person, visit }) => (
        <Row
          key={`advice-${visit.id}`}
          icon={NotebookPen}
          title={`Advice from ${visit.doctor.name}`}
          detail={person.fullName}
          onPress={() =>
            router.push({ pathname: '/my/people/[id]/care/[visitId]', params: { id: person.id, visitId: visit.id } })
          }
        />
      ))}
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
