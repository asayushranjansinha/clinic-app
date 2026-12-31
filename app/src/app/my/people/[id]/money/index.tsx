// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import { formatMoney } from '@clinic/shared';
import { useQuery } from '@tanstack/react-query';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Wallet } from 'lucide-react-native';
import { BalanceCard } from '@/money/balance-card';
import { billStatus, describeLines, describeReceipt, signedAmount } from '@/money/describe';
import { myAccount, useMyPeople } from '@/my/queries';
import type { MyAccount } from '@/my/types';
import { Button } from '@/ui/button';
import { Chip } from '@/ui/chip';
import { Pending } from '@/ui/feedback';
import { formatDate, formatMoment } from '@/ui/format';
import { Row } from '@/ui/list';
import { Screen } from '@/ui/screen';
import { Section } from '@/ui/section';
import { Text } from '@/ui/text';

/** One person's bills and payments, and the way to pay. */
export default function MyMoneyScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const person = useMyPeople().data?.find((one) => one.id === id);
  const { data, error, refetch } = useQuery(myAccount(id));
  return (
    <Screen back title="Bills and payments" onRefresh={refetch}>
      {data ? (
        <>
          <BalanceCard name={person?.fullName ?? ''} account={data} />
          <Entries personId={id} account={data} />
        </>
      ) : (
        <Pending error={error} onRetry={() => void refetch()} />
      )}
    </Screen>
  );
}

function Entries({ personId, account }: { personId: string; account: MyAccount }) {
  const router = useRouter();
  const { today, due, bills, receipts, upiId, paysOnline } = account;
  const params = { id: personId };
  return (
    <>
      {due > 0 && (paysOnline || upiId) && (
        <Button
          label={`Pay ${formatMoney(due)}`}
          icon={Wallet}
          onPress={() => router.push({ pathname: '/my/people/[id]/money/pay', params })}
        />
      )}
      <Section title="Bills" isEmpty={bills.length === 0}>
        {bills.map((bill) => (
          <Row
            key={bill.id}
            title={describeLines(bill)}
            detail={`${formatMoney(bill.total)}, ${formatDate(bill.issuedOn, today)}`}
            trailing={<Chip label={billStatus(bill)} tone={billStatus(bill) === 'Paid' ? 'highlight' : 'neutral'} />}
            onPress={() => router.push({ pathname: '/my/people/[id]/money/[billId]', params: { ...params, billId: bill.id } })}
          />
        ))}
      </Section>
      <Section title="Payments" isEmpty={receipts.length === 0}>
        {receipts.map((receipt) => (
          <Row
            key={receipt.id}
            title={describeReceipt(receipt)}
            detail={[formatMoment(receipt.at), ...receipt.bills].join(' · ')}
            trailing={<Text variant="label">{signedAmount(receipt)}</Text>}
          />
        ))}
      </Section>
    </>
  );
}
