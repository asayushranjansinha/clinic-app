// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import { StyleSheet, View } from 'react-native';
import { useStaff } from '@/api/queries';
import { Stat } from '@/ui/card';
import { space } from '@/ui/theme';

/** Who can use the app now. People who are switched off are not counted. */
export function TeamNumbers() {
  const { data: staff } = useStaff();
  const active = staff?.filter((person) => person.active);
  const phones = active?.reduce((total, person) => total + person.devices.length, 0);
  return (
    <View style={styles.row}>
      <Stat label="Team" value={active?.length ?? '–'} />
      <Stat label="Doctors" value={active?.filter((person) => person.isDoctor).length ?? '–'} />
      <Stat label="Phones" value={phones ?? '–'} />
    </View>
  );
}

const styles = StyleSheet.create({ row: { flexDirection: 'row', gap: space.sm } });
