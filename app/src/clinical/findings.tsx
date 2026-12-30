// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import { StyleSheet, View } from 'react-native';
import { Text } from '@/ui/text';
import { colors, radius, space } from '@/ui/theme';

interface FindingsProps {
  /** A value of null stands for a question that was left open. */
  findings: readonly { key: string; label: string; value: string | null }[];
}

/** Questions with what was answered. */
export function Findings({ findings }: FindingsProps) {
  if (findings.length === 0) return null;
  return (
    <View style={styles.card}>
      {findings.map(({ key, label, value }) => (
        <View key={key} accessible style={styles.finding}>
          <Text variant="caption" color={colors.muted}>{label}</Text>
          {value === null ? <Text color={colors.muted}>Not answered</Text> : <Text variant="label">{value}</Text>}
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: colors.surface, borderRadius: radius.lg, padding: space.lg, gap: space.lg },
  finding: { gap: 2 },
});
