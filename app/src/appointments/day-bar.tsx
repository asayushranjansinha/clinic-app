// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import { addDays } from '@clinic/shared';
import { ChevronLeft, ChevronRight, type LucideIcon } from 'lucide-react-native';
import { Pressable, StyleSheet, View } from 'react-native';
import { formatDate } from '@/ui/format';
import { Text } from '@/ui/text';
import { colors, radius, space } from '@/ui/theme';

interface DayBarProps {
  date: string;
  today: string;
  onChange: (date: string) => void;
}

/** Steps through days. Tapping the date in the middle returns to today. */
export function DayBar({ date, today, onChange }: DayBarProps) {
  const isToday = date === today;
  return (
    <View style={styles.bar}>
      <Step icon={ChevronLeft} label="Day before" onPress={() => onChange(addDays(date, -1))} />
      <Pressable
        accessibilityRole="button"
        accessibilityHint={isToday ? undefined : 'Goes back to today'}
        disabled={isToday}
        onPress={() => onChange(today)}
        style={styles.date}
      >
        <Text variant="label">{isToday ? `Today, ${formatDate(date, today)}` : formatDate(date, today)}</Text>
        {!isToday && <Text variant="caption" color={colors.muted}>Tap for today</Text>}
      </Pressable>
      <Step icon={ChevronRight} label="Day after" onPress={() => onChange(addDays(date, 1))} />
    </View>
  );
}

function Step({ icon: Icon, label, onPress }: { icon: LucideIcon; label: string; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      hitSlop={6}
      onPress={onPress}
      style={({ pressed }) => [styles.step, pressed && styles.pressed]}
    >
      <Icon size={20} color={colors.ink} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  bar: {
    minHeight: 60,
    flexDirection: 'row',
    alignItems: 'center',
    padding: space.sm,
    borderRadius: radius.pill,
    backgroundColor: colors.surface,
  },
  date: { flex: 1, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  step: {
    width: 44,
    height: 44,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.raised,
  },
  pressed: { opacity: 0.6 },
});
