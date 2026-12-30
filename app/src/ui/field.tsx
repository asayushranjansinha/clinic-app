// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import { Eye, EyeOff } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, StyleSheet, TextInput, type TextInputProps, View } from 'react-native';
import { Text } from './text';
import { colors, fonts, radius, space } from './theme';

interface FieldProps extends TextInputProps {
  label: string;
  hint?: string;
  /** Fixed text before the value, such as a country code. */
  prefix?: string;
  /** What is wrong with the value. Takes the place of the hint. */
  problem?: string;
}

export function Field({ label, hint, prefix, problem, secureTextEntry, ...input }: FieldProps) {
  const [focused, setFocused] = useState(false);
  const [hidden, setHidden] = useState(true);
  return (
    <View style={styles.wrap}>
      <Text variant="label">{label}</Text>
      <View style={[styles.box, focused && styles.focused, Boolean(problem) && styles.wrong]}>
        {prefix && <Text color={colors.muted} style={styles.prefix}>{prefix}</Text>}
        <TextInput
          accessibilityLabel={label}
          placeholderTextColor={colors.muted}
          {...input}
          secureTextEntry={secureTextEntry && hidden}
          onFocus={(event) => {
            setFocused(true);
            input.onFocus?.(event);
          }}
          onBlur={(event) => {
            setFocused(false);
            input.onBlur?.(event);
          }}
          style={[styles.input, input.multiline && styles.multiline]}
        />
        {secureTextEntry && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={hidden ? 'Show password' : 'Hide password'}
            hitSlop={12}
            onPress={() => setHidden(!hidden)}
          >
            {hidden ? <Eye size={20} color={colors.muted} /> : <EyeOff size={20} color={colors.muted} />}
          </Pressable>
        )}
      </View>
      {(problem ?? hint) && (
        <Text variant="caption" color={problem ? colors.danger : colors.muted}>{problem ?? hint}</Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: space.sm },
  box: {
    minHeight: 56,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: space.lg,
    borderRadius: radius.md,
    borderWidth: 1.5,
    borderColor: colors.raised,
    backgroundColor: colors.raised,
  },
  focused: { borderColor: colors.primary },
  wrong: { borderColor: colors.danger },
  prefix: { fontSize: 16, marginRight: space.sm },
  // As tall as its box, so the page scrolls the whole box clear of the keyboard.
  input: { flex: 1, alignSelf: 'stretch', fontFamily: fonts.medium, fontSize: 16, color: colors.ink, paddingVertical: space.md },
  multiline: { minHeight: 96, paddingTop: space.md, textAlignVertical: 'top' },
});
