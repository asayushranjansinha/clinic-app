// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import { StyleSheet, View } from 'react-native';
import { Avatar } from './avatar';
import { Chip } from './chip';
import { Text } from './text';
import { colors, space } from './theme';

interface ProfileHeadProps {
  name: string;
  detail?: string;
  status?: string;
  /** Whether the status describes someone who can use the app now. */
  active?: boolean;
}

/** Introduces a person at the top of their page. */
export function ProfileHead({ name, detail, status, active = true }: ProfileHeadProps) {
  return (
    <View style={styles.head}>
      <Avatar name={name} size={84} fill={colors.surface} />
      <View style={styles.words}>
        <Text variant="title" style={styles.centered}>{name}</Text>
        {detail && <Text color={colors.muted} style={styles.centered}>{detail}</Text>}
      </View>
      {status && <Chip label={status} tone={active ? 'highlight' : 'neutral'} />}
    </View>
  );
}

const styles = StyleSheet.create({
  head: { alignItems: 'center', gap: space.md },
  words: { gap: space.xs },
  centered: { textAlign: 'center' },
});
