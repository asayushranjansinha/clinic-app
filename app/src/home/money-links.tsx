// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import { useRouter } from 'expo-router';
import { Banknote, ChartNoAxesColumn } from 'lucide-react-native';
import { usePermissions } from '@/session/use-session';
import { List, Row } from '@/ui/list';

/** The clinic's money: the day's total for the owner, and the drawer for whoever counts it. */
export function MoneyLinks() {
  const router = useRouter();
  const may = usePermissions();
  if (!may('cash.close') && !may('reports.view')) return null;
  return (
    <List>
      {may('reports.view') && (
        <Row
          icon={ChartNoAxesColumn}
          title="Money collected"
          detail="Cash, UPI and card, day by day"
          onPress={() => router.push('/money/day')}
        />
      )}
      {may('cash.close') && (
        <Row
          icon={Banknote}
          title="Count the cash"
          detail="At the end of the day"
          onPress={() => router.push('/money/cash')}
        />
      )}
    </List>
  );
}
