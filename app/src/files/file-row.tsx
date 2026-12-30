// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import { useRouter } from 'expo-router';
import type { PatientFile } from '@/api/types';
import { formatDate } from '@/ui/format';
import { Row } from '@/ui/list';
import { KIND_ICONS, nameFile } from './describe';

interface FileRowProps {
  patientId: string;
  file: PatientFile;
  today: string;
}

export function FileRow({ patientId, file, today }: FileRowProps) {
  const router = useRouter();
  return (
    <Row
      icon={KIND_ICONS[file.kind]}
      title={nameFile(file)}
      detail={[formatDate(file.addedOn, today), file.shared && 'Patient can see it'].filter(Boolean).join(' · ')}
      onPress={() =>
        router.push({ pathname: '/patients/[id]/files/[fileId]', params: { id: patientId, fileId: file.id } })
      }
    />
  );
}
