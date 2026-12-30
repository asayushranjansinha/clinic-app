// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import { type ChartKind, parseMoney, uuidv7 } from '@clinic/shared';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Alert } from 'react-native';
import { useOperation } from '@/api/queries';
import type { PricedService } from '@/api/types';
import { type PlanDraft, PlanFields, planOf } from '@/clinical/plan-fields';
import { Button } from '@/ui/button';
import { Choice } from '@/ui/choice';
import { ErrorNote } from '@/ui/feedback';
import { Field } from '@/ui/field';

const CHARTS: readonly { value: ChartKind; label: string }[] = [
  { value: 'none', label: 'Nothing' },
  { value: 'teeth', label: 'Teeth' },
  { value: 'body', label: 'Part of the body' },
];

/** Adds a service, or changes the one given. */
export function ServiceForm({ specialty, service }: { specialty: string; service?: PricedService }) {
  const router = useRouter();
  const [id] = useState(() => service?.id ?? uuidv7());
  const [version] = useState(service?.version);
  const [title, setTitle] = useState(service?.title ?? '');
  const [price, setPrice] = useState(service ? String(service.price / 100) : '');
  const [chartKind, setChartKind] = useState<ChartKind>(service?.chartKind ?? 'none');
  const [plan, setPlan] = useState<PlanDraft>({
    sessions: String(service?.sessions ?? 1),
    gapDays: String(service?.gapDays ?? ''),
  });
  const add = useOperation('add_service');
  const update = useOperation('update_service');
  const busy = add.isPending || update.isPending;

  const amount = parseMoney(price);
  const planned = planOf(plan);
  const details = planned && { title, price: amount, sessions: planned.sessionsPlanned, gapDays: planned.gapDays, chartKind };
  const done = { onSuccess: () => router.back() };
  const save = (active: boolean) =>
    service ? update.mutate({ id, version, active, details }, done) : add.mutate({ id, specialty, details }, done);
  const confirmStop = () =>
    Alert.alert(`Stop offering ${service?.title}?`, 'Past bills and treatments stay as they are. You can offer it again later.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Stop offering', style: 'destructive', onPress: () => save(false) },
    ]);

  const canSave = Boolean(title.trim()) && amount !== null && details !== null;
  const isActive = service?.active ?? true;
  return (
    <>
      <Field label="Name" autoCapitalize="sentences" maxLength={100} value={title} onChangeText={setTitle} />
      <Field
        label="Price"
        prefix="₹"
        keyboardType="decimal-pad"
        hint={`For all its visits together.${service ? ' Bills and treatments already made keep their price.' : ''}`}
        value={price}
        onChangeText={setPrice}
        {...(price.trim() !== '' && amount === null && { problem: 'Please check this amount.' })}
      />
      <PlanFields draft={plan} onChange={setPlan} />
      <Choice
        label="What does the doctor mark on a chart?"
        options={CHARTS}
        selected={[chartKind]}
        onToggle={setChartKind}
      />
      <ErrorNote error={add.error ?? update.error} />
      <Button
        label={!service ? 'Add service' : isActive ? 'Save changes' : 'Save and offer again'}
        busy={busy}
        disabled={!canSave}
        onPress={() => save(true)}
      />
      {service && isActive && (
        <Button label="Stop offering this" kind="danger" disabled={busy || !canSave} onPress={confirmStop} />
      )}
    </>
  );
}
