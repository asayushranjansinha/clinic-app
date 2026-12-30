// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useCashDay } from '@/api/queries';
import { CashCount } from '@/money/cash-count';
import { Pending } from '@/ui/feedback';
import { formatDate } from '@/ui/format';
import { List, Row } from '@/ui/list';
import { Screen } from '@/ui/screen';
import { Text } from '@/ui/text';
import { space } from '@/ui/theme';

export default function CashScreen() {
  const [date, setDate] = useState<string | null>(null);
  const { data, error, refetch } = useCashDay(date);
  const others = data?.uncounted.filter((day) => day !== data.date) ?? [];
  return (
    <Screen back title="Count the cash">
      {data ? (
        <>
          <CashCount key={data.date} day={data} />
          {(others.length > 0 || data.date !== data.today) && (
            <View style={styles.section}>
              <Text variant="heading">Other days</Text>
              <List>
                {data.date !== data.today && <Row title="Today" onPress={() => setDate(null)} />}
                {others.map((day) => (
                  <Row key={day} title={formatDate(day, data.today)} detail="Needs counting" onPress={() => setDate(day)} />
                ))}
              </List>
            </View>
          )}
        </>
      ) : (
        <Pending error={error} onRetry={() => void refetch()} />
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({ section: { gap: space.md } });
