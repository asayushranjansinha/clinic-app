// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import { useRouter } from 'expo-router';
import { Chip } from '@/ui/chip';
import { List, Row } from '@/ui/list';
import { describeMyStatus, describeWhen } from './describe';
import type { MyVisit } from './types';

/** Visits as rows. Each opens its page. */
export function VisitRows({ visits, today, showPerson }: { visits: MyVisit[]; today: string; showPerson: boolean }) {
  const router = useRouter();
  return (
    <List>
      {visits.map((visit) => {
        const status = describeMyStatus(visit, today);
        return (
          <Row
            key={visit.id}
            title={describeWhen(visit, today)}
            detail={[showPerson && visit.person.fullName, visit.doctor.name].filter(Boolean).join(' · ')}
            trailing={status && <Chip label={status} tone="neutral" />}
            onPress={() => router.push({ pathname: '/my/visits/[id]', params: { id: visit.id } })}
          />
        );
      })}
    </List>
  );
}
