// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import { formatMoney } from '@clinic/shared';
import { StyleSheet, View } from 'react-native';
import type { Recovery } from '@/api/types';
import { HeroCard } from '@/ui/card';
import { Text } from '@/ui/text';
import { colors, space } from '@/ui/theme';

/** What calls and messages brought in lately. */
export function ResultsCard({ results: { days, contacted, cameBack, received } }: { results: Recovery['results'] }) {
  return (
    <HeroCard>
      <Text variant="caption" color={colors.onPrimaryMuted}>Received after getting in touch, last {days} days</Text>
      <View style={styles.words}>
        <Text variant="display" color={colors.onPrimary}>{formatMoney(received)}</Text>
        <Text color={colors.onPrimaryMuted}>
          {contacted} {contacted === 1 ? 'patient' : 'patients'} contacted, {cameBack} came back
        </Text>
      </View>
    </HeroCard>
  );
}

const styles = StyleSheet.create({ words: { gap: space.xs } });
