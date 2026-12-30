// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import { ChevronRight, type LucideIcon } from 'lucide-react-native';
import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Text } from './text';
import { colors, radius, space } from './theme';

/** Rows together on one card. */
export function List({ children }: { children: ReactNode }) {
  return <View style={styles.list}>{children}</View>;
}

interface RowProps {
  title: string;
  detail?: string;
  icon?: LucideIcon;
  /** Shown in place of an icon, such as an avatar. */
  leading?: ReactNode;
  trailing?: ReactNode;
  tone?: 'normal' | 'danger';
  disabled?: boolean;
  onPress?: () => void;
}

export function Row({
  title,
  detail,
  icon: Icon,
  leading,
  trailing,
  tone = 'normal',
  disabled = false,
  onPress,
}: RowProps) {
  const danger = tone === 'danger';
  const content = (
    <>
      {leading}
      {Icon && (
        <View style={[styles.tile, danger && styles.dangerTile]}>
          <Icon size={20} color={danger ? colors.danger : colors.ink} strokeWidth={1.75} />
        </View>
      )}
      <View style={styles.words}>
        <Text variant="label" color={danger ? colors.danger : colors.ink}>{title}</Text>
        {Boolean(detail) && <Text variant="caption" color={colors.muted}>{detail}</Text>}
      </View>
      {trailing}
      {onPress && !danger && <ChevronRight size={18} color={colors.muted} />}
    </>
  );
  if (!onPress) return <View style={styles.row}>{content}</View>;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [styles.row, (pressed || disabled) && styles.pressed]}
    >
      {content}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  list: { backgroundColor: colors.surface, borderRadius: radius.lg, paddingVertical: space.sm },
  row: {
    minHeight: 62,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    paddingHorizontal: space.lg,
    paddingVertical: space.sm,
  },
  pressed: { opacity: 0.55 },
  tile: {
    width: 42,
    height: 42,
    borderRadius: radius.sm,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.raised,
  },
  dangerTile: { backgroundColor: colors.dangerSoft },
  words: { flex: 1, gap: 2 },
});
