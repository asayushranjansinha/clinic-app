// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import { StyleSheet, View } from 'react-native';
import { Text } from './text';
import { colors, radius, space } from './theme';

const TONES = {
  highlight: { fill: colors.highlight, ink: colors.onHighlight },
  neutral: { fill: colors.canvas, ink: colors.muted },
} as const;

/** A short status, such as a role or "Left the team". */
export function Chip({ label, tone = 'highlight' }: { label: string; tone?: keyof typeof TONES }) {
  return (
    <View style={[styles.chip, { backgroundColor: TONES[tone].fill }]}>
      <Text variant="caption" color={TONES[tone].ink}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  chip: { borderRadius: radius.pill, paddingHorizontal: space.md, paddingVertical: 6, flexShrink: 1 },
});
