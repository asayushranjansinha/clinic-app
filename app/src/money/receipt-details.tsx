// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import { CalendarDays, FileText, MessageSquareText, ReceiptText, UserRound } from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';
import { useOperation } from '@/api/queries';
import type { Receipt } from '@/api/types';
import { usePermissions } from '@/session/use-session';
import { Chip } from '@/ui/chip';
import { formatMoment } from '@/ui/format';
import { List, Row } from '@/ui/list';
import { Text } from '@/ui/text';
import { colors, space } from '@/ui/theme';
import { describeReceipt, signedAmount } from './describe';
import { ReasonStep } from './reason-step';

export function ReceiptDetails({ receipt }: { receipt: Receipt }) {
  const may = usePermissions();
  const cancel = useOperation('cancel_receipt');
  const { id, kind, at, byName, bills, note, cancelReason } = receipt;
  const isPayment = kind === 'payment';
  return (
    <>
      <View style={styles.head}>
        <Text variant="display">{signedAmount(receipt)}</Text>
        <Text color={colors.muted}>{describeReceipt(receipt)}</Text>
        {cancelReason !== null && <Chip label="Cancelled" tone="neutral" />}
      </View>
      <List>
        <Row icon={CalendarDays} title={formatMoment(at)} />
        <Row icon={UserRound} title={byName} detail={isPayment ? 'Received by' : 'Given back by'} />
        {bills.length > 0 && <Row icon={ReceiptText} title={bills.join(', ')} detail="Paid for" />}
        {isPayment && bills.length === 0 && cancelReason === null && <Row icon={ReceiptText} title="Kept for the next bill" />}
        {note && <Row icon={MessageSquareText} title={note} detail="Reason" />}
        {cancelReason !== null && <Row icon={FileText} title={cancelReason} detail="Why it was cancelled" />}
      </List>
      {may('payments.adjust') && cancelReason === null && (
        <ReasonStep
          label="Cancel this entry"
          hint="Only for a mistake. It will count as if it never happened."
          busy={cancel.isPending}
          error={cancel.error}
          onConfirm={(reason) => cancel.mutate({ id, reason })}
        />
      )}
    </>
  );
}

const styles = StyleSheet.create({ head: { gap: space.sm, alignItems: 'flex-start' } });
