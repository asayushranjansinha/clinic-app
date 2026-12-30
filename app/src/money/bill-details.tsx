// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import { billPage, parseMoney } from '@clinic/shared';
import { useRouter } from 'expo-router';
import { HandCoins } from 'lucide-react-native';
import { useState } from 'react';
import { useOperation } from '@/api/queries';
import type { Bill, Patient } from '@/api/types';
import { onPaper } from '@/documents/paper';
import { PaperActions } from '@/documents/paper-actions';
import { useLetterhead } from '@/documents/use-letterhead';
import { usePermissions } from '@/session/use-session';
import { Button } from '@/ui/button';
import { ErrorNote } from '@/ui/feedback';
import { Field } from '@/ui/field';
import { BillStatement } from './bill-statement';
import { dueOn } from './describe';
import { ReasonStep } from './reason-step';

export function BillDetails({ bill, patient }: { bill: Bill; patient: Patient }) {
  const router = useRouter();
  const may = usePermissions();
  const { id, patientId, number, cancelled, cancelReason } = bill;
  const due = dueOn(bill);
  const letterhead = useLetterhead();
  return (
    <>
      <BillStatement bill={bill} cancelReason={cancelReason} />
      {due > 0 && (
        <Button
          label="Take a payment"
          icon={HandCoins}
          onPress={() => router.push({ pathname: '/patients/[id]/money/pay', params: { id: patientId, billId: id } })}
        />
      )}
      {letterhead && (
        <PaperActions paper={{ html: billPage(letterhead, onPaper(patient), bill), fileName: `Bill ${number}` }} />
      )}
      {may('payments.adjust') && !cancelled && <Adjust bill={bill} />}
    </>
  );
}

/** What only the owner can do to a bill. */
function Adjust({ bill: { id, version, lines, discount } }: { bill: Bill }) {
  const [typed, setTyped] = useState<string | null>(null);
  const change = useOperation('change_discount');
  const cancel = useOperation('cancel_bill');
  const full = lines.reduce((sum, { amount }) => sum + amount, 0);
  const amount = typed?.trim() === '' ? 0 : parseMoney(typed ?? '');
  const isWrong = amount === null || amount > full;

  if (typed !== null) {
    return (
      <>
        <Field
          label="Discount"
          prefix="₹"
          hint="Leave it empty for none."
          keyboardType="decimal-pad"
          autoFocus
          value={typed}
          onChangeText={setTyped}
          {...(isWrong && { problem: 'Please check this amount.' })}
        />
        <ErrorNote error={change.error} />
        <Button
          label="Save the discount"
          busy={change.isPending}
          disabled={isWrong}
          onPress={() => change.mutate({ id, version, discount: amount }, { onSuccess: () => setTyped(null) })}
        />
        <Button label="Leave it as it is" kind="soft" disabled={change.isPending} onPress={() => setTyped(null)} />
      </>
    );
  }
  return (
    <>
      <Button
        label={discount > 0 ? 'Change the discount' : 'Give a discount'}
        kind="soft"
        onPress={() => setTyped(discount > 0 ? String(discount / 100) : '')}
      />
      <ReasonStep
        label="Cancel this bill"
        hint="Money already paid is kept for the patient's next bill."
        busy={cancel.isPending}
        error={cancel.error}
        onConfirm={(reason) => cancel.mutate({ id, version, reason })}
      />
    </>
  );
}
