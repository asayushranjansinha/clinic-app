// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { List } from './list';
import { Text } from './text';
import { colors, space } from './theme';

/** Rows under a heading. Says so when there are none. */
export function Section({ title, isEmpty = false, children }: { title: string; isEmpty?: boolean; children: ReactNode }) {
  return (
    <View style={styles.section}>
      <Text variant="heading">{title}</Text>
      {isEmpty ? <Text color={colors.muted}>None yet.</Text> : <List>{children}</List>}
    </View>
  );
}

const styles = StyleSheet.create({ section: { gap: space.md } });
