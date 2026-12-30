// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import { Check } from 'lucide-react-native';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Text } from './text';
import { colors, PAGE_MARGIN, radius, space } from './theme';

interface ChoiceProps<T extends string> {
  label: string;
  options: readonly { value: T; label: string }[];
  selected: readonly T[];
  onToggle: (value: T) => void;
  /** Whether several options can be on together. */
  multiple?: boolean;
}

export function Choice<T extends string>({ label, options, selected, onToggle, multiple = false }: ChoiceProps<T>) {
  return (
    <View style={styles.wrap}>
      <Text variant="label">{label}</Text>
      <View style={styles.options}>
        {options.map((option) => (
          <Option
            key={option.value}
            label={option.label}
            on={selected.includes(option.value)}
            role={multiple ? 'checkbox' : 'radio'}
            onPress={() => onToggle(option.value)}
          />
        ))}
      </View>
    </View>
  );
}

interface FilterBarProps<T extends string> {
  /** What is being filtered, for screen readers. */
  label: string;
  options: readonly { value: T; label: string }[];
  selected: T;
  onSelect: (value: T) => void;
}

/** Narrows down a list. One row that scrolls sideways, so a long choice never pushes the list away. */
export function FilterBar<T extends string>({ label, options, selected, onSelect }: FilterBarProps<T>) {
  return (
    <ScrollView
      horizontal
      accessibilityLabel={label}
      showsHorizontalScrollIndicator={false}
      style={styles.bar}
      contentContainerStyle={styles.barOptions}
    >
      {options.map(({ value, label: name }) => (
        <Option key={value} label={name} on={value === selected} role="radio" onPress={() => onSelect(value)} />
      ))}
    </ScrollView>
  );
}

interface OptionProps {
  label: string;
  on: boolean;
  role: 'checkbox' | 'radio';
  onPress: () => void;
}

function Option({ label, on, role, onPress }: OptionProps) {
  return (
    <Pressable
      accessibilityRole={role}
      accessibilityState={{ checked: on }}
      onPress={onPress}
      style={[styles.option, on && styles.on]}
    >
      {/* Only where several can be on. In a single choice the fill is enough, and nothing shifts on a tap. */}
      {on && role === 'checkbox' && <Check size={16} color={colors.onPrimary} />}
      <Text variant="label" color={on ? colors.onPrimary : colors.ink}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: space.sm },
  options: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  // Runs to the edges of the screen, past the page's own margin.
  bar: { flexGrow: 0, marginHorizontal: -PAGE_MARGIN },
  barOptions: { gap: space.sm, paddingHorizontal: PAGE_MARGIN },
  option: {
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: space.lg,
    borderRadius: radius.pill,
    backgroundColor: colors.surface,
  },
  on: { backgroundColor: colors.primary },
});
