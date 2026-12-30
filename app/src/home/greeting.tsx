// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import { StyleSheet, View } from 'react-native';
import { Avatar } from '@/ui/avatar';
import { Text } from '@/ui/text';
import { colors, space } from '@/ui/theme';

/** "Good morning" and who is signed in. */
export function Greeting({ name }: { name: string }) {
  return (
    <View style={styles.row}>
      <Avatar name={name} fill={colors.surface} />
      <View style={styles.words}>
        <Text variant="caption" color={colors.muted}>{partOfDay(new Date().getHours())}</Text>
        <Text variant="heading">{name}</Text>
      </View>
    </View>
  );
}

function partOfDay(hour: number): string {
  if (hour < 12) return 'Good morning';
  return hour < 17 ? 'Good afternoon' : 'Good evening';
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  words: { flex: 1 },
});
