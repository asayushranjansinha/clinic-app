// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import { READINGS, type ReadingName } from '@clinic/shared';
import { StyleSheet, TextInput, View } from 'react-native';
import { Choice } from '@/ui/choice';
import { Text } from '@/ui/text';
import { colors, fonts, radius, space } from '@/ui/theme';
import { isReadingWrong } from './visit-draft';

interface ReadingFieldProps {
  name: ReadingName;
  label: string;
  /** What was typed so far, by reading type. */
  values: Record<string, string>;
  onChange: (type: string, text: string) => void;
}

const PAIN_LEVELS = Array.from({ length: 11 }, (_, level) => ({ value: String(level), label: String(level) }));

/** Takes one health reading. Pain is tapped; everything else is typed on a number pad. */
export function ReadingField({ name, label, values, onChange }: ReadingFieldProps) {
  const { parts, unit } = READINGS[name];
  if (name === 'pain') {
    const current = values.pain ?? '';
    return (
      <Choice
        label={`${label}, from 0 to 10`}
        options={PAIN_LEVELS}
        selected={[current]}
        onToggle={(level) => onChange('pain', level === current ? '' : level)}
      />
    );
  }
  const wrong = parts.find(({ type }) => isReadingWrong(type, values[type] ?? ''));
  return (
    <View style={styles.wrap}>
      <View style={styles.row}>
        <View style={styles.words}>
          <Text variant="label">{label}</Text>
          <Text variant="caption" color={colors.muted}>{unit}</Text>
        </View>
        {parts.map((part) => (
          <TextInput
            key={part.type}
            accessibilityLabel={parts.length > 1 ? `${label}, ${part.label.toLowerCase()}` : label}
            keyboardType="decimal-pad"
            maxLength={6}
            placeholder={parts.length > 1 ? part.label : '–'}
            placeholderTextColor={colors.muted}
            value={values[part.type] ?? ''}
            onChangeText={(text) => onChange(part.type, text)}
            style={[styles.input, part === wrong && styles.wrong]}
          />
        ))}
      </View>
      {wrong && (
        <Text variant="caption" color={colors.danger}>
          {`This should be a number from ${wrong.min} to ${wrong.max}.`}
        </Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: space.xs },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  words: { flex: 1 },
  input: {
    width: 84,
    height: 52,
    borderRadius: radius.md,
    borderWidth: 1.5,
    borderColor: colors.raised,
    backgroundColor: colors.raised,
    color: colors.ink,
    fontFamily: fonts.medium,
    fontSize: 16,
    textAlign: 'center',
  },
  wrong: { borderColor: colors.danger },
});
