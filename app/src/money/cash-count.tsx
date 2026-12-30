// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import { cashToCount, formatMoney, parseMoney } from '@clinic/shared';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useOperation } from '@/api/queries';
import type { CashDay } from '@/api/types';
import { Button } from '@/ui/button';
import { HeroCard } from '@/ui/card';
import { ErrorNote } from '@/ui/feedback';
import { Field } from '@/ui/field';
import { formatDate, formatMoment } from '@/ui/format';
import { Text } from '@/ui/text';
import { colors, space } from '@/ui/theme';

/** Compares the cash in the drawer with what the app says should be there. */
export function CashCount({ day }: { day: CashDay }) {
  const { received, givenBack, closed, date, today } = day;
  const expected = cashToCount(day);
  const [counting, setCounting] = useState(closed === null);
  const isStale = closed !== null && closed.expected !== expected;
  return (
    <>
      <HeroCard>
        <Text variant="caption" color={colors.onPrimaryMuted}>
          {date === today ? 'Cash that came in today' : `Cash from ${formatDate(date, today)}`}
        </Text>
        <View style={styles.amount}>
          <Text variant="display" color={colors.onPrimary}>{formatMoney(expected)}</Text>
          {givenBack > 0 && (
            <Text color={colors.onPrimaryMuted}>
              {formatMoney(received)} received, {formatMoney(givenBack)} given back
              {givenBack > received && '. The rest came from the change in the drawer.'}
            </Text>
          )}
        </View>
      </HeroCard>
      {closed && (
        <View style={styles.closed}>
          <Text variant="heading">
            {closed.counted === closed.expected
              ? `Counted ${formatMoney(closed.counted)}, all correct`
              : `Counted ${formatMoney(closed.counted)}, ${describeGap(closed.counted - closed.expected)}`}
          </Text>
          <Text color={colors.muted}>By {closed.byName}, {formatMoment(closed.at)}</Text>
          {closed.note && <Text>{closed.note}</Text>}
          {isStale && <Text color={colors.danger}>The cash changed after this count. Please count again.</Text>}
        </View>
      )}
      {counting ? (
        <CountForm key={expected} date={date} expected={expected} onSaved={() => setCounting(false)} />
      ) : (
        <Button label="Count again" kind={isStale ? 'primary' : 'soft'} onPress={() => setCounting(true)} />
      )}
    </>
  );
}

const describeGap = (gap: number) => (gap < 0 ? `${formatMoney(-gap)} short` : `${formatMoney(gap)} too much`);

function CountForm({ date, expected, onSaved }: { date: string; expected: number; onSaved: () => void }) {
  const [typed, setTyped] = useState('');
  const [note, setNote] = useState('');
  const close = useOperation('close_cash');
  const counted = parseMoney(typed);
  const gap = counted === null ? 0 : counted - expected;
  return (
    <>
      <Field
        label="Cash you counted"
        prefix="₹"
        hint="Leave out the change you keep in the drawer every day."
        keyboardType="decimal-pad"
        value={typed}
        onChangeText={setTyped}
        {...(typed.trim() !== '' && counted === null && { problem: 'Please check this amount.' })}
        {...(gap !== 0 && { problem: `That is ${describeGap(gap)}.` })}
      />
      {gap !== 0 && (
        <Field label="What happened?" autoCapitalize="sentences" maxLength={300} value={note} onChangeText={setNote} />
      )}
      <ErrorNote error={close.error} />
      <Button
        label="Save the count"
        busy={close.isPending}
        disabled={counted === null || (gap !== 0 && !note.trim())}
        onPress={() =>
          close.mutate({ day: date, expected, counted, note: gap === 0 ? null : note.trim() }, { onSuccess: onSaved })
        }
      />
    </>
  );
}

const styles = StyleSheet.create({ amount: { gap: space.xs }, closed: { gap: space.xs } });
