// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import { useRouter } from 'expo-router';
import type { Patient } from '@/api/types';
import { Avatar } from '@/ui/avatar';
import { Chip } from '@/ui/chip';
import { List, Row } from '@/ui/list';
import { describeInList } from './describe';

interface PatientRowsProps {
  patients: Patient[];
  /** What a tap does, in place of opening the patient's page. */
  onChoose?: (patient: Patient) => void;
}

/** Patients to choose from. Each opens their page. */
export function PatientRows({ patients, onChoose }: PatientRowsProps) {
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
          onPress={() =>
            onChoose ? onChoose(patient) : router.push({ pathname: '/patients/[id]', params: { id: patient.id } })
          }
        />
      ))}
    </List>
  );
}
