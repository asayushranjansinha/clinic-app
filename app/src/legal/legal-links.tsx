// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import { Link } from 'expo-router';
import { StyleSheet } from 'react-native';
import { Text } from '@/ui/text';
import { colors } from '@/ui/theme';

/** Lets people read the documents before they sign in. */
export function LegalLinks() {
  return (
    <Text variant="caption" color={colors.muted} style={styles.line}>
      Read our{' '}
      <Link href="/legal/terms" style={styles.link}>Terms of use</Link>
      {' and '}
      <Link href="/legal/privacy" style={styles.link}>Privacy policy</Link>
    </Text>
  );
}

const styles = StyleSheet.create({
  line: { textAlign: 'center' },
  link: { color: colors.ink, textDecorationLine: 'underline' },
});
