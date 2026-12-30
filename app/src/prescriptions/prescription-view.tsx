// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import { describeMedicine, type Prescription, prescriptionPage } from '@clinic/shared';
import { MessageSquareText, Pill } from 'lucide-react-native';
import type { Patient } from '@/api/types';
import { onPaper } from '@/documents/paper';
import { PaperActions } from '@/documents/paper-actions';
import { useLetterhead } from '@/documents/use-letterhead';
import { List, Row } from '@/ui/list';

interface PrescriptionViewProps {
  patient: Patient;
  prescription: Prescription;
  returnBy: string | null;
}

/** A prescription to read, print or share. */
export function PrescriptionView({ patient, prescription, returnBy }: PrescriptionViewProps) {
  const letterhead = useLetterhead();
  const { items, advice, issuedOn } = prescription;
  return (
    <>
      <List>
        {items.map((medicine, index) => (
          <Row key={index} icon={Pill} title={medicine.name} detail={describeMedicine(medicine)} />
        ))}
        {advice && <Row icon={MessageSquareText} title={advice} detail="Advice" />}
      </List>
      {letterhead && (
        <PaperActions
          paper={{
            html: prescriptionPage(letterhead, onPaper(patient), prescription, returnBy),
            fileName: `Prescription ${patient.fullName} ${issuedOn}`,
          }}
        />
      )}
    </>
  );
}
