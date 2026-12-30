// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { messageOf } from '@/api/client';
import { Button } from './button';
import { Text } from './text';
import { colors, radius, space } from './theme';

/** Shows what went wrong beside the action that failed. Renders nothing without an error. */
export function ErrorNote({ error }: { error: unknown }) {
  if (!error) return null;
  return (
    <View accessibilityLiveRegion="polite" accessibilityRole="alert" style={styles.note}>
      <Text variant="caption" color={colors.danger}>{messageOf(error)}</Text>
    </View>
  );
}

/** Stands in for content that is loading or could not be loaded. */
export function Pending({ error, onRetry }: { error: unknown; onRetry: () => void }) {
  if (!error) return <ActivityIndicator accessibilityLabel="Loading" color={colors.primary} style={styles.loading} />;
  return (
    <View style={styles.failed}>
      <ErrorNote error={error} />
      <Button label="Try again" kind="quiet" onPress={onRetry} />
    </View>
  );
}

/** Points out a gap in what the phone has. `what` begins the sentence, such as "Earlier visits are". */
export function NotSaved({ what }: { what: string }) {
  return <Text color={colors.muted}>{what} not on this phone. You will see them when internet is back.</Text>;
}

const styles = StyleSheet.create({
  note: { backgroundColor: colors.dangerSoft, borderRadius: radius.sm, padding: space.md },
  loading: { marginTop: space.xxl },
  failed: { gap: space.sm },
});
