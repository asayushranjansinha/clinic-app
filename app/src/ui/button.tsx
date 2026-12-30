// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import type { LucideIcon } from 'lucide-react-native';
import { ActivityIndicator, Pressable, type StyleProp, StyleSheet, type ViewStyle } from 'react-native';
import { Text } from './text';
import { colors, radius, space } from './theme';

const KINDS = {
  primary: { fill: colors.primary, ink: colors.onPrimary },
  accent: { fill: colors.highlight, ink: colors.onHighlight },
  soft: { fill: colors.raised, ink: colors.ink },
  quiet: { fill: 'transparent', ink: colors.ink },
  danger: { fill: colors.dangerSoft, ink: colors.danger },
} as const;

interface ButtonProps {
  label: string;
  onPress: () => void;
  kind?: keyof typeof KINDS;
  icon?: LucideIcon;
  /** For use inside a card or a row. */
  compact?: boolean;
  busy?: boolean;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
}

export function Button({
  label,
  onPress,
  kind = 'primary',
  icon: Icon,
  compact = false,
  busy = false,
  disabled = false,
  style,
}: ButtonProps) {
  const inactive = busy || disabled;
  const { fill, ink } = KINDS[kind];
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: inactive, busy }}
      disabled={inactive}
      onPress={onPress}
      style={({ pressed }) => [
        styles.base,
        compact && styles.compact,
        { backgroundColor: fill },
        disabled && styles.disabled,
        pressed && styles.pressed,
        style,
      ]}
    >
      {busy ? (
        <ActivityIndicator color={ink} />
      ) : (
        <>
          {Icon && <Icon size={18} color={ink} />}
          <Text variant="label" color={ink} style={styles.label}>{label}</Text>
        </>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: {
    minHeight: 56,
    flexDirection: 'row',
    gap: space.sm,
    borderRadius: radius.pill,
    paddingHorizontal: space.xl,
    paddingVertical: space.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  compact: { minHeight: 46, paddingHorizontal: space.lg, paddingVertical: space.sm },
  label: { textAlign: 'center', flexShrink: 1 },
  disabled: { opacity: 0.35 },
  pressed: { opacity: 0.75 },
});
