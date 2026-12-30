// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import { useRouter } from 'expo-router';
import { Row } from '@/ui/list';
import { formatDate } from '@/ui/format';
import type { PastVisit } from './types';

/** Finished visits as rows of a list. */
export function PastVisitRows({ personId, visits, today }: { personId: string; visits: PastVisit[]; today: string }) {
  const router = useRouter();
  return visits.map(({ id, date, doctor, work }) => (
    <Row
      key={id}
      title={formatDate(date, today)}
      detail={[doctor.name, ...work.map(({ title }) => title)].join(' · ')}
      onPress={() => router.push({ pathname: '/my/people/[id]/care/[visitId]', params: { id: personId, visitId: id } })}
    />
  ));
}
