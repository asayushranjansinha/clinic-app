// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import { Check } from 'lucide-react-native';
import { Pressable, StyleSheet, View } from 'react-native';
import { Text } from './text';
import { colors, radius, space } from './theme';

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
        {options.map((option) => {
          const on = selected.includes(option.value);
          return (
            <Pressable
              key={option.value}
              accessibilityRole={multiple ? 'checkbox' : 'radio'}
              accessibilityState={{ checked: on }}
              onPress={() => onToggle(option.value)}
              style={[styles.option, on && styles.on]}
            >
              {on && <Check size={16} color={colors.onPrimary} />}
              <Text variant="label" color={on ? colors.onPrimary : colors.ink}>{option.label}</Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: space.sm },
  options: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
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
