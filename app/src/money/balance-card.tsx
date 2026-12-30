// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import { formatMoney } from '@clinic/shared';
import { StyleSheet, View } from 'react-native';
import type { Account } from '@/api/types';
import { HeroCard } from '@/ui/card';
import { Text } from '@/ui/text';
import { colors, space } from '@/ui/theme';

/** What one person has to pay, or has paid in advance. */
export function BalanceCard({ name, account }: { name: string; account: Pick<Account, 'due' | 'advance' | 'incomplete'> }) {
  const { due, advance, incomplete } = account;
  return (
    <HeroCard>
      <Text variant="caption" color={colors.onPrimaryMuted}>{name}</Text>
      <View style={styles.balance}>
        <Text variant="display" color={colors.onPrimary}>{formatMoney(due > 0 ? due : advance)}</Text>
        <Text color={colors.onPrimaryMuted}>{incomplete ? 'taken on this phone' : describeRest(due, advance)}</Text>
      </View>
    </HeroCard>
  );
}

function describeRest(due: number, advance: number): string {
  if (due > 0) return 'to pay';
  return advance > 0 ? 'paid in advance, used by the next bill' : 'Nothing to pay';
}

const styles = StyleSheet.create({ balance: { gap: space.xs } });
