// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import type { Prescription } from '@clinic/shared';
import { useRouter } from 'expo-router';
import { Pill } from 'lucide-react-native';
import { formatDate } from '@/ui/format';
import { Row } from '@/ui/list';

interface PrescriptionRowsProps {
  personId: string;
  prescriptions: Prescription[];
  today: string;
}

/** Prescriptions as rows of a list, told apart by their medicines. */
export function PrescriptionRows({ personId, prescriptions, today }: PrescriptionRowsProps) {
  const router = useRouter();
  return prescriptions.map(({ id, items, issuedOn, doctor }) => (
    <Row
      key={id}
      icon={Pill}
      title={items.map(({ name }) => name).join(', ')}
      detail={`${doctor.name}, ${formatDate(issuedOn, today)}`}
      onPress={() =>
        router.push({ pathname: '/my/people/[id]/prescriptions/[prescriptionId]', params: { id: personId, prescriptionId: id } })
      }
    />
  ));
}
