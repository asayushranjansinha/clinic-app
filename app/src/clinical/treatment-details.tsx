// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import { describeSites, formatMoney, nextTreatmentStatuses, type TreatmentStatus } from '@clinic/shared';
import { useRouter } from 'expo-router';
import { CalendarDays, IndianRupee, MapPin, Repeat, Stethoscope } from 'lucide-react-native';
import { useState } from 'react';
import { Alert, StyleSheet, View } from 'react-native';
import { useOperation } from '@/api/queries';
import type { Treatment, Visit } from '@/api/types';
import { Button } from '@/ui/button';
import { Chip } from '@/ui/chip';
import { ErrorNote } from '@/ui/feedback';
import { formatDate } from '@/ui/format';
import { List, Row } from '@/ui/list';
import { Text } from '@/ui/text';
import { colors, space } from '@/ui/theme';
import { describeProgress, TREATMENT_STATUS } from './describe';
import { type PlanDraft, PlanFields, planOf } from './plan-fields';

interface TreatmentDetailsProps {
  treatment: Treatment;
  visits: Visit[];
  today: string;
}

export function TreatmentDetails({ treatment, visits, today }: TreatmentDetailsProps) {
  const router = useRouter();
  const { id, patientId, title, chartKind, sites, status, price, gapDays, startedOn, doctor } = treatment;
  const sessions = visits.filter(({ work }) => work.some(({ treatmentId }) => treatmentId === id));
  return (
    <>
      <View style={styles.head}>
        <Text variant="title">{title}</Text>
        <Chip label={TREATMENT_STATUS[status]} tone={status === 'active' ? 'highlight' : 'neutral'} />
      </View>
      <List>
        {sites.length > 0 && <Row icon={MapPin} title={describeSites(chartKind, sites)} />}
        <Row
          icon={Repeat}
          title={describeProgress(treatment)}
          {...(gapDays !== null && { detail: gapDays === 1 ? 'Every day' : `Every ${gapDays} days` })}
        />
        <Row icon={IndianRupee} title={formatMoney(price)} detail="Price for the whole treatment" />
        <Row icon={Stethoscope} title={doctor.name} detail="Planned by" />
        {startedOn && <Row icon={CalendarDays} title={formatDate(startedOn, today)} detail="Started" />}
      </List>
      <TreatmentSteps treatment={treatment} />
      <View style={styles.section}>
        <Text variant="heading">Visits</Text>
        {sessions.length === 0 && <Text color={colors.muted}>None yet.</Text>}
        {sessions.length > 0 && (
          <List>
            {sessions.map((visit) => {
              const { sessionNo, workDone } = visit.work.find(({ treatmentId }) => treatmentId === id)!;
              return (
                <Row
                  key={visit.id}
                  title={`Visit ${sessionNo}, ${formatDate(visit.date, today)}`}
                  {...(workDone && { detail: workDone })}
                  {...(!visit.finished && { trailing: <Chip label="Not finished" tone="neutral" /> })}
                  onPress={() =>
                    router.push({ pathname: '/patients/[id]/visits/[visitId]', params: { id: patientId, visitId: visit.id } })
                  }
                />
              );
            })}
          </List>
        )}
      </View>
    </>
  );
}

function describeStep(from: TreatmentStatus, to: TreatmentStatus): string {
  if (to === 'finished') return 'Treatment is complete';
  if (to === 'stopped') return from === 'proposed' ? 'Patient said no' : 'Stop this treatment';
  return from === 'proposed' ? 'Patient agreed, start it' : 'Take it up again';
}

function TreatmentSteps({ treatment }: { treatment: Treatment }) {
  const { id, version, status, sessionsDone, sessionsPlanned } = treatment;
  const [plan, setPlan] = useState<PlanDraft | null>(null);
  const move = useOperation<{ id: string; version: number; status: TreatmentStatus }>('set_treatment_status');
  const change = useOperation('change_treatment');
  const planned = plan && planOf(plan);
  const busy = move.isPending || change.isPending;

  const go = (next: TreatmentStatus) => move.mutate({ id, version, status: next });
  const choose = (next: TreatmentStatus) => {
    if (next !== 'stopped' && !(next === 'finished' && sessionsDone < sessionsPlanned)) return go(next);
    const left = sessionsPlanned - sessionsDone;
    Alert.alert(
      `${describeStep(status, next)}?`,
      left > 0 && status === 'active' ? `${left} of the planned visits ${left === 1 ? 'is' : 'are'} not done.` : 'You can take it up again later.',
      [
        { text: 'Go back', style: 'cancel' },
        { text: 'Yes', style: next === 'stopped' ? 'destructive' : 'default', onPress: () => go(next) },
      ],
    );
  };

  if (plan) {
    return (
      <>
        <PlanFields draft={plan} onChange={setPlan} />
        <Text variant="caption" color={colors.muted}>The agreed price stays the same.</Text>
        <ErrorNote error={change.error} />
        <Button
          label="Save the plan"
          busy={change.isPending}
          disabled={!planned}
          onPress={() => change.mutate({ id, version, ...planned }, { onSuccess: () => setPlan(null) })}
        />
        <Button label="Leave it as it was" kind="soft" disabled={busy} onPress={() => setPlan(null)} />
      </>
    );
  }
  const isDue = status !== 'active' || sessionsDone >= sessionsPlanned;
  const step = (next: TreatmentStatus) => (
    <Button
      key={next}
      label={describeStep(status, next)}
      kind={next === 'stopped' ? 'danger' : isDue ? 'primary' : 'soft'}
      busy={move.isPending && move.variables.status === next}
      disabled={busy}
      onPress={() => choose(next)}
    />
  );
  const steps = nextTreatmentStatuses(status);
  return (
    <>
      <ErrorNote error={move.error} />
      {steps.filter((next) => next !== 'stopped').map(step)}
      {(status === 'proposed' || status === 'active') && (
        <Button
          label="Change number of visits"
          kind="soft"
          disabled={busy}
          onPress={() => setPlan({ sessions: String(sessionsPlanned), gapDays: String(treatment.gapDays ?? '') })}
        />
      )}
      {steps.includes('stopped') && step('stopped')}
    </>
  );
}

const styles = StyleSheet.create({
  head: { gap: space.sm, alignItems: 'flex-start' },
  section: { gap: space.md },
});
