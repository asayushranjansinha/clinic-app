// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import { StyleSheet, View } from 'react-native';
import { usePatientSearch } from '@/api/queries';
import { Text } from '@/ui/text';
import { colors, space } from '@/ui/theme';
import { PatientRows } from './patient-rows';

/** Shows who already has this number, so nobody is registered twice by accident. */
export function RegisteredAlready({ phone }: { phone: string }) {
  const { data, isPlaceholderData } = usePatientSearch(phone);
  if (!data?.patients.length || isPlaceholderData) return null;
  return (
    <View style={styles.section}>
      <Text variant="heading">Already on this number</Text>
      <Text variant="caption" color={colors.muted}>
        Open the patient if they are here. Continue only for a new family member.
      </Text>
      <PatientRows patients={data.patients} />
    </View>
  );
}

const styles = StyleSheet.create({ section: { gap: space.md } });
