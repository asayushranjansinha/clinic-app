// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import { billPage } from '@clinic/shared';
import { useQuery } from '@tanstack/react-query';
import { useLocalSearchParams } from 'expo-router';
import { onPaper } from '@/documents/paper';
import { PaperActions } from '@/documents/paper-actions';
import { useLetterhead } from '@/documents/use-letterhead';
import { BillStatement } from '@/money/bill-statement';
import { myAccount, useMyPeople } from '@/my/queries';
import { useSession } from '@/session/use-session';
import { Pending } from '@/ui/feedback';
import { Screen } from '@/ui/screen';
import { Text } from '@/ui/text';
import { colors } from '@/ui/theme';

export default function MyBillScreen() {
  const { id, billId } = useLocalSearchParams<{ id: string; billId: string }>();
  const phone = useSession()?.user.phone ?? null;
  const letterhead = useLetterhead();
  const person = useMyPeople().data?.find((one) => one.id === id);
  const { data, error, refetch } = useQuery(myAccount(id));
  const bill = data?.bills.find((one) => one.id === billId);
  return (
    <Screen back title="Bill" onRefresh={refetch}>
      {!data && <Pending error={error} onRetry={() => void refetch()} />}
      {data && !bill && <Text color={colors.muted}>The clinic took back this bill.</Text>}
      {bill && <BillStatement bill={bill} />}
      {bill && person && letterhead && (
        <PaperActions
          paper={{
            html: billPage(letterhead, onPaper({ ...person, phone, allergies: [] }), bill),
            fileName: `Bill ${bill.number}`,
          }}
        />
      )}
    </Screen>
  );
}
