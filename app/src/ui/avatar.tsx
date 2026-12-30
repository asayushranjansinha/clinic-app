// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import { StyleSheet, View } from 'react-native';
import { Text } from './text';
import { colors } from './theme';

interface AvatarProps {
  name: string;
  size?: number;
  fill?: string;
}

/** A person's initials. Hidden from screen readers because the name is always beside it. */
export function Avatar({ name, size = 46, fill = colors.raised }: AvatarProps) {
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[styles.circle, { width: size, height: size, borderRadius: size / 2, backgroundColor: fill }]}
    >
      <Text variant="label" maxFontSizeMultiplier={1} style={{ fontSize: size * 0.34, lineHeight: size * 0.46 }}>
        {initialsOf(name)}
      </Text>
    </View>
  );
}

/** "Dr. Asha Rao" gives "AR". */
function initialsOf(name: string): string {
  const words = name.replace(/^dr\.?\s+/i, '').split(/\s+/).filter(Boolean);
  const picked = words.length > 1 ? [words[0], words.at(-1)] : words;
  return picked.map((word) => word?.charAt(0).toUpperCase()).join('');
}

const styles = StyleSheet.create({ circle: { alignItems: 'center', justifyContent: 'center' } });
