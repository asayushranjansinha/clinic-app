// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import { useRouter } from 'expo-router';
import type { Patient } from '@/api/types';
import { Avatar } from '@/ui/avatar';
import { Chip } from '@/ui/chip';
import { List, Row } from '@/ui/list';
import { describeInList } from './describe';

/** Patients to choose from. Each opens their page. */
export function PatientRows({ patients }: { patients: Patient[] }) {
  const router = useRouter();
  return (
    <List>
      {patients.map((patient) => (
        <Row
          key={patient.id}
          leading={<Avatar name={patient.fullName} />}
          title={patient.fullName}
          detail={describeInList(patient)}
          trailing={patient.archived && <Chip label="Removed" tone="neutral" />}
          onPress={() => router.push({ pathname: '/patients/[id]', params: { id: patient.id } })}
        />
      ))}
    </List>
  );
}
