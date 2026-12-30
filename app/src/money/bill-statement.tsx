// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import { formatMoney } from '@clinic/shared';
import { StyleSheet, View } from 'react-native';
import { Chip } from '@/ui/chip';
import { formatFullDate } from '@/ui/format';
import { List, Row } from '@/ui/list';
import { Text } from '@/ui/text';
import { colors, radius, space } from '@/ui/theme';
import { billStatus, dueOn, type PlainBill } from './describe';

/** What a bill is for, and what is left to pay of it. */
export function BillStatement({ bill, cancelReason = null }: { bill: PlainBill; cancelReason?: string | null }) {
  const { number, issuedOn, lines, discount, total, paid, cancelled } = bill;
  const due = dueOn(bill);
  const status = billStatus(bill);
  return (
    <>
      <View style={styles.head}>
        <Text variant="title">{number}</Text>
        <Text color={colors.muted}>{formatFullDate(issuedOn)}</Text>
        <Chip label={status} tone={status === 'Paid' ? 'highlight' : 'neutral'} />
      </View>
      {cancelReason && <Text color={colors.muted}>Cancelled: {cancelReason}</Text>}
      <List>
        {lines.map((line) => (
          <Row
            key={line.serviceId ?? line.treatmentId}
            title={line.title}
            {...(line.quantity > 1 && { detail: `${line.quantity} × ${formatMoney(line.amount / line.quantity)}` })}
            trailing={<Text variant="label">{formatMoney(line.amount)}</Text>}
          />
        ))}
      </List>
      <View style={styles.sums}>
        {discount > 0 && <Sum label="Discount" value={`−${formatMoney(discount)}`} />}
        <Sum label="Total" value={formatMoney(total)} />
        {!cancelled && <Sum label="Paid" value={formatMoney(paid)} />}
        {due > 0 && <Sum label="To pay" value={formatMoney(due)} strong />}
      </View>
    </>
  );
}

function Sum({ label, value, strong = false }: { label: string; value: string; strong?: boolean }) {
  return (
    <View accessible style={styles.sum}>
      <Text color={strong ? colors.ink : colors.muted}>{label}</Text>
      <Text variant={strong ? 'heading' : 'label'}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  head: { gap: space.sm, alignItems: 'flex-start' },
  sums: { backgroundColor: colors.surface, borderRadius: radius.lg, padding: space.lg, gap: space.md },
  sum: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
});
