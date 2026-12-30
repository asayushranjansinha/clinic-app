// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import { formatMoney, PAYMENT_MODES, type PaymentMode, parseMoney, uuidv7 } from '@clinic/shared';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { useOperation } from '@/api/queries';
import { Button } from '@/ui/button';
import { Choice } from '@/ui/choice';
import { ErrorNote } from '@/ui/feedback';
import { Field } from '@/ui/field';

const MODES = (Object.keys(PAYMENT_MODES) as PaymentMode[]).map((value) => ({ value, label: PAYMENT_MODES[value] }));

interface PaymentFormProps {
  patientId: string;
  /** Everything the patient owes. */
  due: number;
  /** Without a saved copy, nobody can say what is owed. */
  isDueKnown: boolean;
  /** A bill to pay first, with what is left on it. */
  bill?: { id: string; due: number } | undefined;
}

export function PaymentForm({ patientId, due, isDueKnown, bill }: PaymentFormProps) {
  const router = useRouter();
  const [id] = useState(() => uuidv7());
  const suggested = bill?.due ?? due;
  const [typed, setTyped] = useState(suggested > 0 ? String(suggested / 100) : '');
  const [mode, setMode] = useState<PaymentMode | null>(null);
  const take = useOperation('take_payment');
  const amount = parseMoney(typed);
  const extra = (amount ?? 0) - due;
  return (
    <>
      <Field
        label="Amount received"
        prefix="₹"
        keyboardType="decimal-pad"
        value={typed}
        onChangeText={setTyped}
        {...(due > 0 && { hint: `${formatMoney(due)} to pay in all.` })}
        {...(extra > 0 && isDueKnown && { hint: `${formatMoney(extra)} will be kept for the next bill.` })}
        {...(typed.trim() !== '' && !amount && { problem: 'Please check this amount.' })}
      />
      <Choice label="How did they pay?" options={MODES} selected={mode ? [mode] : []} onToggle={setMode} />
      <ErrorNote error={take.error} />
      <Button
        label={amount ? `Save payment of ${formatMoney(amount)}` : 'Save payment'}
        busy={take.isPending}
        disabled={!amount || !mode}
        onPress={() =>
          take.mutate({ id, patientId, amount, mode, billId: bill?.id ?? null }, { onSuccess: () => router.back() })
        }
      />
    </>
  );
}

/** Returns money the patient paid in advance. */
export function GiveBackForm({ patientId, advance }: { patientId: string; advance: number }) {
  const router = useRouter();
  const [id] = useState(() => uuidv7());
  const [typed, setTyped] = useState(String(advance / 100));
  const [mode, setMode] = useState<PaymentMode | null>(null);
  const [reason, setReason] = useState('');
  const give = useOperation('give_back');
  const amount = parseMoney(typed);
  const isWrong = !amount || amount > advance;
  return (
    <>
      <Field
        label="Amount to give back"
        prefix="₹"
        hint={`Up to ${formatMoney(advance)}, paid in advance.`}
        keyboardType="decimal-pad"
        value={typed}
        onChangeText={setTyped}
        {...(typed.trim() !== '' && isWrong && { problem: `You can give back up to ${formatMoney(advance)}.` })}
      />
      <Choice label="How do you give it back?" options={MODES} selected={mode ? [mode] : []} onToggle={setMode} />
      <Field label="Why?" autoCapitalize="sentences" maxLength={300} value={reason} onChangeText={setReason} />
      <ErrorNote error={give.error} />
      <Button
        label={isWrong ? 'Give back' : `Give back ${formatMoney(amount)}`}
        busy={give.isPending}
        disabled={isWrong || !mode || !reason.trim()}
        onPress={() => give.mutate({ id, patientId, amount, mode, reason }, { onSuccess: () => router.back() })}
      />
    </>
  );
}
