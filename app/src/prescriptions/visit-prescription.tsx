// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import { type Prescription, uuidv7 } from '@clinic/shared';
import { useRouter } from 'expo-router';
import { Pill } from 'lucide-react-native';
import { Alert, StyleSheet, View } from 'react-native';
import { useOperation } from '@/api/queries';
import type { Patient, Visit } from '@/api/types';
import { useSession } from '@/session/use-session';
import { Button } from '@/ui/button';
import { ErrorNote } from '@/ui/feedback';
import { Text } from '@/ui/text';
import { colors, space } from '@/ui/theme';
import { PrescriptionView } from './prescription-view';

interface VisitPrescriptionProps {
  patient: Patient;
  visit: Visit;
  prescription: Prescription | undefined;
}

/** The prescription of one visit. Only the doctor of that visit writes or changes it. */
export function VisitPrescription({ patient, visit, prescription }: VisitPrescriptionProps) {
  const router = useRouter();
  const isMine = useSession()?.user.id === visit.doctor.id;
  const takeBack = useOperation('issue_prescription');
  const isGiven = prescription !== undefined && prescription.items.length > 0;
  if (!isMine && !prescription) return null;

  const write = () =>
    router.push({
      pathname: '/patients/[id]/visits/[visitId]/prescription',
      params: { id: patient.id, visitId: visit.id },
    });
  const confirmTakingBack = () =>
    Alert.alert('Take back this prescription?', 'It can no longer be printed. Ask the patient to return any paper copy.', [
      { text: 'Keep it', style: 'cancel' },
      {
        text: 'Take back',
        style: 'destructive',
        onPress: () =>
          prescription &&
          takeBack.mutate({
            id: uuidv7(),
            patientId: patient.id,
            visitId: visit.id,
            items: [],
            advice: null,
            replacesId: prescription.id,
          }),
      },
    ]);
  return (
    <View style={styles.section}>
      <Text variant="heading">Prescription</Text>
      {isGiven ? (
        <PrescriptionView patient={patient} prescription={prescription} returnBy={visit.returnBy} />
      ) : (
        <Text color={colors.muted}>{prescription ? 'The prescription was taken back.' : 'None for this visit.'}</Text>
      )}
      {isMine && (
        <Button
          label={isGiven ? 'Change prescription' : 'Write a prescription'}
          kind={isGiven ? 'soft' : 'accent'}
          icon={Pill}
          disabled={takeBack.isPending}
          onPress={write}
        />
      )}
      <ErrorNote error={takeBack.error} />
      {isMine && isGiven && (
        <Button label="Take back prescription" kind="danger" busy={takeBack.isPending} onPress={confirmTakingBack} />
      )}
    </View>
  );
}

const styles = StyleSheet.create({ section: { gap: space.md } });
