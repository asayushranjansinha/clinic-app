// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import { useQuery } from '@tanstack/react-query';
import { useLocalSearchParams } from 'expo-router';
import { StyleSheet, View } from 'react-native';
import { myRecord, useMyPeople } from '@/my/queries';
import { PrescriptionView } from '@/prescriptions/prescription-view';
import { useSession } from '@/session/use-session';
import { Pending } from '@/ui/feedback';
import { formatFullDate } from '@/ui/format';
import { Screen } from '@/ui/screen';
import { Text } from '@/ui/text';
import { colors, space } from '@/ui/theme';

export default function MyPrescriptionScreen() {
  const { id, prescriptionId } = useLocalSearchParams<{ id: string; prescriptionId: string }>();
  const phone = useSession()?.user.phone ?? null;
  const people = useMyPeople();
  const record = useQuery(myRecord(id));
  const person = people.data?.find((one) => one.id === id);
  const prescription = record.data?.prescriptions.find((one) => one.id === prescriptionId);
  const refresh = () => Promise.all([people.refetch(), record.refetch()]);
  return (
    <Screen back title="Prescription" onRefresh={refresh}>
      {!record.data && <Pending error={record.error} onRetry={() => void refresh()} />}
      {record.data && !prescription && (
        <Text color={colors.muted}>The doctor has replaced this prescription. Go back to see the new one.</Text>
      )}
      {record.data && prescription && person && (
        <>
          <View style={styles.head}>
            <Text variant="title">{formatFullDate(prescription.issuedOn)}</Text>
            <Text color={colors.muted}>{`${prescription.doctor.name}, for ${person.fullName}`}</Text>
          </View>
          <PrescriptionView
            patient={{ ...person, phone, allergies: record.data.allergies }}
            prescription={prescription}
            returnBy={record.data.visits.find((visit) => visit.id === prescription.visitId)?.returnBy ?? null}
          />
        </>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({ head: { gap: space.xs } });
