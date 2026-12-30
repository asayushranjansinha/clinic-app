// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import { formatMoney } from '@clinic/shared';
import { useRouter } from 'expo-router';
import { HandCoins, ReceiptText } from 'lucide-react-native';
import { type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import type { Account } from '@/api/types';
import { usePermissions } from '@/session/use-session';
import { Button } from '@/ui/button';
import { HeroCard } from '@/ui/card';
import { Chip } from '@/ui/chip';
import { NotSaved } from '@/ui/feedback';
import { formatDate, formatMoment } from '@/ui/format';
import { List, Row } from '@/ui/list';
import { Text } from '@/ui/text';
import { colors, space } from '@/ui/theme';
import { billStatus, describeLines, describeReceipt, signedAmount } from './describe';

/** One patient's bills and payments, the latest first. */
export function PatientAccount({ patientId, name, account }: { patientId: string; name: string; account: Account }) {
  const router = useRouter();
  const may = usePermissions();
  const { due, advance, bills, receipts, unbilled, today, incomplete } = account;
  const params = { id: patientId };
  return (
    <>
      <HeroCard>
        <Text variant="caption" color={colors.onPrimaryMuted}>{name}</Text>
        <View style={styles.balance}>
          <Text variant="display" color={colors.onPrimary}>{formatMoney(due > 0 ? due : advance)}</Text>
          <Text color={colors.onPrimaryMuted}>
            {incomplete ? 'taken on this phone' : describeRest(due, advance)}
          </Text>
        </View>
      </HeroCard>
      {incomplete && <NotSaved what="Earlier bills and payments are" />}
      {unbilled.length > 0 && (
        <Text color={colors.muted}>No bill yet for {unbilled.map(({ title }) => title).join('; ')}.</Text>
      )}
      <Button
        label="Take a payment"
        icon={HandCoins}
        kind={due > 0 ? 'primary' : 'soft'}
        onPress={() => router.push({ pathname: '/patients/[id]/money/pay', params })}
      />
      <Button
        label="Make a bill"
        icon={ReceiptText}
        kind={due > 0 ? 'soft' : 'primary'}
        onPress={() => router.push({ pathname: '/patients/[id]/money/bills/new', params })}
      />
      {may('payments.adjust') && advance > 0 && (
        <Button
          label="Give money back"
          kind="soft"
          onPress={() => router.push({ pathname: '/patients/[id]/money/give-back', params })}
        />
      )}
      <Section title="Bills" isEmpty={bills.length === 0}>
        {bills.map((bill) => (
          <Row
            key={bill.id}
            title={describeLines(bill)}
            detail={`${formatMoney(bill.total)}, ${formatDate(bill.issuedOn, today)}`}
            trailing={<Chip label={billStatus(bill)} tone={billStatus(bill) === 'Paid' ? 'highlight' : 'neutral'} />}
            onPress={() => router.push({ pathname: '/patients/[id]/money/bills/[billId]', params: { ...params, billId: bill.id } })}
          />
        ))}
      </Section>
      <Section title="Payments" isEmpty={receipts.length === 0}>
        {receipts.map((receipt) => (
          <Row
            key={receipt.id}
            title={describeReceipt(receipt)}
            detail={receipt.cancelReason === null ? formatMoment(receipt.at) : 'Cancelled'}
            trailing={<Text variant="label" color={receipt.cancelReason === null ? colors.ink : colors.muted}>{signedAmount(receipt)}</Text>}
            onPress={() =>
              router.push({ pathname: '/patients/[id]/money/receipts/[receiptId]', params: { ...params, receiptId: receipt.id } })
            }
          />
        ))}
      </Section>
    </>
  );
}

function describeRest(due: number, advance: number): string {
  if (due > 0) return 'to pay';
  return advance > 0 ? 'paid in advance, used by the next bill' : 'Nothing to pay';
}

function Section({ title, isEmpty, children }: { title: string; isEmpty: boolean; children: ReactNode }) {
  return (
    <View style={styles.section}>
      <Text variant="heading">{title}</Text>
      {isEmpty ? <Text color={colors.muted}>None yet.</Text> : <List>{children}</List>}
    </View>
  );
}

const styles = StyleSheet.create({ balance: { gap: space.xs }, section: { gap: space.md } });
