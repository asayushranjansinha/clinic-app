// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import { StyleSheet, View } from 'react-native';
import { useLatestPrescription } from '@/api/queries';
import type { Patient } from '@/api/types';
import { Pending } from '@/ui/feedback';
import { formatFullDate } from '@/ui/format';
import { Text } from '@/ui/text';
import { colors, space } from '@/ui/theme';
import { PrescriptionView } from './prescription-view';

/** The newest prescription, for reception to print. Doctors see all of them with the visits. */
export function LatestPrescription({ patient }: { patient: Patient }) {
  const { data, error, refetch } = useLatestPrescription(patient.id);
  return (
    <View style={styles.section}>
      <Text variant="heading">Prescription</Text>
      {!data && <Pending error={error} onRetry={() => void refetch()} />}
      {data && !data.prescription && <Text color={colors.muted}>None to print.</Text>}
      {data?.prescription && (
        <>
          <Text color={colors.muted}>
            {data.prescription.doctor.name}, {formatFullDate(data.prescription.issuedOn)}
          </Text>
          <PrescriptionView patient={patient} prescription={data.prescription} returnBy={data.returnBy} />
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({ section: { gap: space.md } });
