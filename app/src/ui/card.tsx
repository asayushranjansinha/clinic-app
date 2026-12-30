// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { Text } from './text';
import { colors, radius, space } from './theme';

export function Card({ children }: { children: ReactNode }) {
  return <View style={styles.card}>{children}</View>;
}

/** The one dark card on a screen, on top of a stack of sheets. It holds what matters most right now. */
export function HeroCard({ children }: { children: ReactNode }) {
  return (
    <View>
      <View style={[styles.sheet, styles.farSheet]} />
      <View style={[styles.sheet, styles.nearSheet]} />
      <View style={styles.hero}>{children}</View>
    </View>
  );
}

/** One number with its meaning. Place several side by side in a row. */
export function Stat({ label, value }: { label: string; value: string | number }) {
  return (
    <View accessible accessibilityLabel={`${label}: ${value}`} style={styles.stat}>
      <Text variant="caption" color={colors.muted}>{label}</Text>
      <Text variant="title">{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: colors.surface, borderRadius: radius.lg, padding: space.xl, gap: space.lg },
  sheet: { height: 9, borderTopLeftRadius: radius.md, borderTopRightRadius: radius.md },
  farSheet: { marginHorizontal: 34, backgroundColor: '#D2D1C8' },
  nearSheet: { marginHorizontal: 18, backgroundColor: '#BFBEB4' },
  hero: { backgroundColor: colors.primary, borderRadius: radius.lg, padding: 20, gap: space.lg },
  stat: { flex: 1, backgroundColor: colors.surface, borderRadius: radius.md, padding: space.lg, gap: space.xs },
});
