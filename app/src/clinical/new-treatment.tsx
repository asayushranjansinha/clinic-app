// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import { parseMoney, uuidv7 } from '@clinic/shared';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { useOperation } from '@/api/queries';
import type { ChartCondition, Service, Setup } from '@/api/types';
import { Button } from '@/ui/button';
import { Choice } from '@/ui/choice';
import { ErrorNote } from '@/ui/feedback';
import { Field } from '@/ui/field';
import { Text } from '@/ui/text';
import { colors } from '@/ui/theme';
import { type PlanDraft, PlanFields, planOf } from './plan-fields';
import { SitePicker } from './site-picker';

const ANSWERS = [
  { value: 'no', label: 'Not yet' },
  { value: 'yes', label: 'Yes, start it' },
] as const;

interface NewTreatmentProps {
  patientId: string;
  setup: Setup;
  conditions: ChartCondition[];
}

/** Plans a course of care from the clinic's own services. */
export function NewTreatment({ patientId, setup, conditions }: NewTreatmentProps) {
  const router = useRouter();
  const [id] = useState(() => uuidv7());
  const [service, setService] = useState<Service | null>(null);
  const [sites, setSites] = useState<string[]>([]);
  const [plan, setPlan] = useState<PlanDraft>({ sessions: '', gapDays: '' });
  const [price, setPrice] = useState('');
  const [agreed, setAgreed] = useState(false);
  const add = useOperation('add_treatment');

  if (setup.services.length === 0) {
    return <Text color={colors.muted}>The clinic has no services for your specialty yet. The owner can add them.</Text>;
  }
  const choose = (serviceId: string) => {
    const chosen = setup.services.find((one) => one.id === serviceId)!;
    setService(chosen);
    if (chosen.chartKind !== service?.chartKind) setSites([]);
    setPlan({ sessions: String(chosen.sessions), gapDays: chosen.gapDays === null ? '' : String(chosen.gapDays) });
    setPrice(String(chosen.price / 100));
  };
  const toggleSite = (site: string) =>
    setSites(sites.includes(site) ? sites.filter((one) => one !== site) : [...sites, site]);

  const amount = parseMoney(price);
  const planned = planOf(plan);
  const submit = () =>
    service &&
    add.mutate(
      { id, patientId, serviceId: service.id, sites, price: amount, ...planned, agreed },
      { onSuccess: () => router.back() },
    );

  return (
    <>
      <Choice
        label="Treatment"
        options={setup.services.map(({ id: value, title }) => ({ value, label: title }))}
        selected={service ? [service.id] : []}
        onToggle={choose}
      />
      {service && (
        <>
          <SitePicker
            chart={service.chartKind}
            selected={sites}
            onToggle={toggleSite}
            marked={new Set(conditions.filter((one) => one.chartKind === service.chartKind).map(({ site }) => site))}
          />
          <PlanFields draft={plan} onChange={setPlan} />
          <Field
            label="Price for the whole treatment"
            prefix="₹"
            keyboardType="decimal-pad"
            value={price}
            onChangeText={setPrice}
            {...(price.trim() !== '' && amount === null && { problem: 'Please check this amount.' })}
          />
          <Choice
            label="Did the patient agree to the plan and price?"
            options={ANSWERS}
            selected={[agreed ? 'yes' : 'no']}
            onToggle={(answer) => setAgreed(answer === 'yes')}
          />
        </>
      )}
      <ErrorNote error={add.error} />
      <Button
        label="Save treatment"
        busy={add.isPending}
        disabled={!service || !planned || amount === null}
        onPress={submit}
      />
    </>
  );
}
