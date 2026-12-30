// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import { formatMoney, upiLink } from '@clinic/shared';
import { useMutation, useQuery } from '@tanstack/react-query';
import { useLocalSearchParams } from 'expo-router';
import { Landmark, Smartphone } from 'lucide-react-native';
import { Linking } from 'react-native';
import { ApiError } from '@/api/client';
import { useClinic } from '@/api/queries';
import { BalanceCard } from '@/money/balance-card';
import { UpiCode } from '@/money/upi-code';
import { myAccount, useMyPeople } from '@/my/queries';
import { Button } from '@/ui/button';
import { ErrorNote, Pending } from '@/ui/feedback';
import { List, Row } from '@/ui/list';
import { Screen } from '@/ui/screen';
import { Text } from '@/ui/text';
import { colors } from '@/ui/theme';

/** Pays the clinic directly by UPI. The clinic adds the payment once it has arrived. */
export default function PayScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const clinic = useClinic();
  const account = useQuery(myAccount(id));
  const person = useMyPeople().data?.find((one) => one.id === id);
  const refresh = () => Promise.all([clinic.refetch(), account.refetch()]);
  const isReady = clinic.data && account.data && person;
  return (
    <Screen back title="Pay by UPI" onRefresh={refresh}>
      {!isReady && <Pending error={clinic.error ?? account.error} onRetry={() => void refresh()} />}
      {isReady && (
        <>
          <BalanceCard name={person.fullName} account={account.data} />
          {account.data.due > 0 && account.data.upiId ? (
            <Pay
              upiId={account.data.upiId}
              name={clinic.data.name}
              amount={account.data.due}
              note={`Clinic bill ${person.fullName}`}
            />
          ) : (
            <Text color={colors.muted}>There is nothing to pay by UPI now.</Text>
          )}
        </>
      )}
    </Screen>
  );
}

function Pay({ upiId, name, amount, note }: { upiId: string; name: string; amount: number; note: string }) {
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
      <Button label={`Pay ${formatMoney(amount)} in a UPI app`} icon={Smartphone} onPress={() => open.mutate()} />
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
