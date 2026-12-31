// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import { formatMoney, PAYMENT_MODES, type PaymentMode } from '@clinic/shared';
import { useRouter } from 'expo-router';
import { Banknote, CreditCard, Globe, type LucideIcon, Smartphone } from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';
import type { Collections } from '@/api/types';
import { HeroCard, Stat } from '@/ui/card';
import { formatMoment } from '@/ui/format';
import { List, Row } from '@/ui/list';
import { Text } from '@/ui/text';
import { colors, space } from '@/ui/theme';
import { describeReceipt, signedAmount } from './describe';

const ICONS: Record<PaymentMode, LucideIcon> = { cash: Banknote, upi: Smartphone, card: CreditCard, online: Globe };
const MODES = Object.keys(PAYMENT_MODES) as PaymentMode[];
const sum = (amounts: Record<PaymentMode, number>) => MODES.reduce((all, mode) => all + amounts[mode], 0);

/** What a day brought in, for the owner. */
export function CollectionsReport({ report }: { report: Collections }) {
  const router = useRouter();
  const { received, givenBack, billed, totalDue, byStaff, receipts, closed } = report;
  const returned = sum(givenBack);
  return (
    <>
      <HeroCard>
        <Text variant="caption" color={colors.onPrimaryMuted}>Collected</Text>
        <View style={styles.amount}>
          <Text variant="display" color={colors.onPrimary}>{formatMoney(sum(received) - returned)}</Text>
          {returned > 0 && <Text color={colors.onPrimaryMuted}>After giving back {formatMoney(returned)}</Text>}
        </View>
      </HeroCard>
      <List>
        {MODES.filter((mode) => mode !== 'online' || received.online > 0 || givenBack.online > 0).map((mode) => (
          <Row
            key={mode}
            icon={ICONS[mode]}
            title={PAYMENT_MODES[mode]}
            {...(givenBack[mode] > 0 && { detail: `${formatMoney(givenBack[mode])} given back` })}
            trailing={<Text variant="label">{formatMoney(received[mode])}</Text>}
          />
        ))}
      </List>
      <View style={styles.row}>
        <Stat label="Billed that day" value={formatMoney(billed)} />
        <Stat label="All patients owe" value={formatMoney(totalDue)} />
      </View>
      {closed && (
        <Text color={closed.counted === closed.expected ? colors.muted : colors.danger}>
          {closed.byName} counted {formatMoney(closed.counted)} in cash
          {closed.counted === closed.expected ? ', as expected.' : `, but ${formatMoney(closed.expected)} was expected.`}
          {closed.note ? ` “${closed.note}”` : ''}
        </Text>
      )}
      {byStaff.length > 1 && (
        <View style={styles.section}>
          <Text variant="heading">Who received it</Text>
          <List>
            {byStaff.map(({ name, amount }) => (
              <Row key={name} title={name} trailing={<Text variant="label">{formatMoney(amount)}</Text>} />
            ))}
          </List>
        </View>
      )}
      <View style={styles.section}>
        <Text variant="heading">Payments</Text>
        {receipts.length === 0 && <Text color={colors.muted}>None on this day.</Text>}
        {receipts.length > 0 && (
          <List>
            {receipts.map((receipt) => {
              const { id, patientId, patientName, cancelReason, at } = receipt;
              const isCancelled = cancelReason !== null;
              return (
                <Row
                  key={id}
                  title={patientName}
                  detail={isCancelled ? 'Cancelled' : `${describeReceipt(receipt)}, ${formatMoment(at)}`}
                  trailing={<Text variant="label" color={isCancelled ? colors.muted : colors.ink}>{signedAmount(receipt)}</Text>}
                  onPress={() =>
                    router.push({
                      pathname: '/patients/[id]/money/receipts/[receiptId]',
                      params: { id: patientId, receiptId: id },
                    })
                  }
                />
              );
            })}
          </List>
        )}
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  amount: { gap: space.xs },
  row: { flexDirection: 'row', gap: space.sm },
  section: { gap: space.md },
});
