// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import { formatMoney } from '@clinic/shared';
import { useRouter } from 'expo-router';
import { HandCoins, ReceiptText } from 'lucide-react-native';
import type { Account } from '@/api/types';
import { usePermissions } from '@/session/use-session';
import { Button } from '@/ui/button';
import { Chip } from '@/ui/chip';
import { NotSaved } from '@/ui/feedback';
import { formatDate, formatMoment } from '@/ui/format';
import { Row } from '@/ui/list';
import { Section } from '@/ui/section';
import { Text } from '@/ui/text';
import { colors } from '@/ui/theme';
import { BalanceCard } from './balance-card';
import { billStatus, describeLines, describeReceipt, signedAmount } from './describe';

/** One patient's bills and payments, the latest first. */
export function PatientAccount({ patientId, name, account }: { patientId: string; name: string; account: Account }) {
  const router = useRouter();
  const may = usePermissions();
  const { due, advance, bills, receipts, unbilled, today, incomplete } = account;
  const params = { id: patientId };
  return (
    <>
      <BalanceCard name={name} account={account} />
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
