// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import { formatMoney, upiLink } from '@clinic/shared';
import { useMutation, useQuery } from '@tanstack/react-query';
import { useLocalSearchParams } from 'expo-router';
import { CircleCheck, Landmark, Lock, ReceiptText, Smartphone } from 'lucide-react-native';
import { Linking } from 'react-native';
import { ApiError } from '@/api/client';
import { useClinic } from '@/api/queries';
import { BalanceCard } from '@/money/balance-card';
import { describeLines, dueOn } from '@/money/describe';
import { UpiCode } from '@/money/upi-code';
import { myAccount, useMyPeople } from '@/my/queries';
import type { MyAccount } from '@/my/types';
import { useOnlinePayment } from '@/my/use-online-payment';
import { Button } from '@/ui/button';
import { ErrorNote, Pending } from '@/ui/feedback';
import { formatDate } from '@/ui/format';
import { List, Row } from '@/ui/list';
import { Screen } from '@/ui/screen';
import { Text } from '@/ui/text';
import { colors } from '@/ui/theme';

/** Pays everything that is due, inside the app or by UPI straight to the clinic. */
export default function PayScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const clinic = useClinic();
  const account = useQuery(myAccount(id));
  const person = useMyPeople().data?.find((one) => one.id === id);
  const online = useOnlinePayment(id);
  const refresh = () => Promise.all([clinic.refetch(), account.refetch()]);
  const isReady = clinic.data && account.data && person;
  const isPaid = online.data === 'paid';
  return (
    <Screen back title="Pay the clinic" onRefresh={refresh}>
      {!isReady && <Pending error={clinic.error ?? account.error} onRetry={() => void refresh()} />}
      {isReady && (
        <>
          <BalanceCard name={person.fullName} account={account.data} />
          {isPaid && <Thanks amount={online.variables} />}
          {!isPaid && account.data.due === 0 && <Text color={colors.muted}>There is nothing to pay now.</Text>}
          {!isPaid && account.data.due > 0 && (
            <>
              <UnpaidBills account={account.data} />
              {account.data.paysOnline && <PayOnline amount={account.data.due} payment={online} />}
              {account.data.upiId && !online.isPending && (
                <PayByUpi
                  upiId={account.data.upiId}
                  name={clinic.data.name}
                  amount={account.data.due}
                  note={`Clinic bill ${person.fullName}`}
                  isSecondChoice={account.data.paysOnline}
                />
              )}
            </>
          )}
        </>
      )}
    </Screen>
  );
}

/** Says what the money is for. */
function UnpaidBills({ account: { bills, today } }: { account: MyAccount }) {
  return (
    <List>
      {bills
        .filter((bill) => dueOn(bill) > 0)
        .map((bill) => (
          <Row
            key={bill.id}
            icon={ReceiptText}
            title={describeLines(bill)}
            detail={formatDate(bill.issuedOn, today)}
            trailing={<Text variant="label">{formatMoney(dueOn(bill))}</Text>}
          />
        ))}
    </List>
  );
}

function PayOnline({ amount, payment }: { amount: number; payment: ReturnType<typeof useOnlinePayment> }) {
  const { mutate, isPending, data: status, error } = payment;
  return (
    <>
      <Button label={`Pay ${formatMoney(amount)} now`} icon={Lock} busy={isPending} onPress={() => mutate(amount)} />
      <ErrorNote error={error} />
      <Text color={colors.muted}>
        {isPending && 'Waiting for your payment. This page changes as soon as it arrives.'}
        {!isPending && status === undefined && 'By UPI, card or netbanking, on a secure payment page.'}
        {!isPending && status === 'closed' &&
          'The payment did not go through, so nothing was paid here. You can try again. If money still left your account, please ask the clinic before you pay again.'}
        {!isPending && status === 'open' &&
          'No payment has arrived yet. If money left your account, do not pay again. It appears here once the bank confirms it.'}
      </Text>
    </>
  );
}

function Thanks({ amount }: { amount: number | undefined }) {
  return (
    <List>
      <Row icon={CircleCheck} title={`${formatMoney(amount ?? 0)} received`} detail="Thank you. The clinic can see it too." />
    </List>
  );
}

interface PayByUpiProps {
  upiId: string;
  name: string;
  amount: number;
  note: string;
  /** Shown after a way to pay that is confirmed by itself. */
  isSecondChoice: boolean;
}

/** Straight to the clinic's account. The clinic adds the payment once it has arrived. */
function PayByUpi({ upiId, name, amount, note, isSecondChoice }: PayByUpiProps) {
  const link = upiLink({ upiId, name, amount, note });
  const open = useMutation({
    networkMode: 'always',
    mutationFn: () =>
      Linking.openURL(link).catch(() => {
        throw new ApiError('no_upi_app', 'We found no UPI app on this phone. Scan the code with another phone.');
      }),
  });
  return (
    <>
      {isSecondChoice && <Text variant="heading">Or by UPI to the clinic</Text>}
      <Button
        label={`Pay ${formatMoney(amount)} in a UPI app`}
        icon={Smartphone}
        kind={isSecondChoice ? 'soft' : 'primary'}
        onPress={() => open.mutate()}
      />
      <ErrorNote error={open.error} />
      <Text color={colors.muted}>Or scan this code with another phone.</Text>
      <UpiCode link={link} />
      <List>
        <Row icon={Landmark} title={upiId} detail={`UPI ID of ${name}`} />
      </List>
      <Text color={colors.muted}>The clinic adds your payment here after it has arrived. This can take a while.</Text>
    </>
  );
}
