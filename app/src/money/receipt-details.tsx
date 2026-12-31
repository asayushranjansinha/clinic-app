// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import { CalendarDays, FileText, Globe, MessageSquareText, ReceiptText, UserRound } from 'lucide-react-native';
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
  const { id, kind, mode, at, byName, bills, note, cancelReason } = receipt;
  const isPayment = kind === 'payment';
  const isOnline = mode === 'online';
  return (
    <>
      <View style={styles.head}>
        <Text variant="display">{signedAmount(receipt)}</Text>
        <Text color={colors.muted}>{describeReceipt(receipt)}</Text>
        {cancelReason !== null && <Chip label="Cancelled" tone="neutral" />}
      </View>
      <List>
        <Row icon={CalendarDays} title={formatMoment(at)} />
        {isPayment && isOnline ? (
          <Row icon={Globe} title="Paid by the patient in the app" />
        ) : (
          <Row icon={UserRound} title={byName} detail={isPayment ? 'Received by' : 'Given back by'} />
        )}
        {bills.length > 0 && <Row icon={ReceiptText} title={bills.join(', ')} detail="Paid for" />}
        {isPayment && bills.length === 0 && cancelReason === null && <Row icon={ReceiptText} title="Kept for the next bill" />}
        {note && <Row icon={MessageSquareText} title={note} detail="Reason" />}
        {cancelReason !== null && <Row icon={FileText} title={cancelReason} detail="Why it was cancelled" />}
      </List>
      {isOnline && !isPayment && cancelReason === null && (
        <Text color={colors.muted}>It goes back to the card or account it came from. Banks usually take a few working days.</Text>
      )}
      {may('payments.adjust') && !isOnline && cancelReason === null && (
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
