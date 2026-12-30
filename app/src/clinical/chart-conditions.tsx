// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import { type ChartKind, CONDITIONS, describeSites, uuidv7 } from '@clinic/shared';
import { useState } from 'react';
import { Alert, StyleSheet, View } from 'react-native';
import { useOperation } from '@/api/queries';
import type { ChartCondition } from '@/api/types';
import { Button } from '@/ui/button';
import { Choice } from '@/ui/choice';
import { ErrorNote } from '@/ui/feedback';
import { Field } from '@/ui/field';
import { List, Row } from '@/ui/list';
import { Text } from '@/ui/text';
import { colors, space } from '@/ui/theme';
import { SitePicker } from './site-picker';

const nameCondition = ({ chartKind, site, condition }: ChartCondition) =>
  `${describeSites(chartKind, [site])}: ${condition.toLowerCase()}`;

interface ChartConditionsProps {
  patientId: string;
  /** The drawing this doctor marks. Conditions from other specialties are listed too. */
  chart: ChartKind;
  conditions: ChartCondition[];
}

/** Lasting conditions, such as a missing tooth or an old injury. */
export function ChartConditions({ patientId, chart, conditions }: ChartConditionsProps) {
  const [site, setSite] = useState<string | null>(null);
  const marked = new Set(conditions.filter((one) => one.chartKind === chart).map((one) => one.site));
  return (
    <>
      <SitePicker
        chart={chart}
        selected={site ? [site] : []}
        onToggle={(next) => setSite(next === site ? null : next)}
        marked={marked}
      />
      {site ? (
        <AddCondition key={site} patientId={patientId} chart={chart} site={site} onSaved={() => setSite(null)} />
      ) : (
        chart !== 'none' && <Text color={colors.muted}>Tap a place to mark a condition there.</Text>
      )}
      <CurrentConditions conditions={conditions} />
    </>
  );
}

interface AddConditionProps {
  patientId: string;
  chart: ChartKind;
  site: string;
  onSaved: () => void;
}

function AddCondition({ patientId, chart, site, onSaved }: AddConditionProps) {
  const [id] = useState(() => uuidv7());
  const [condition, setCondition] = useState<string | null>(null);
  const [note, setNote] = useState('');
  const add = useOperation('add_condition');
  return (
    <>
      <Choice
        label={`What is there on ${describeSites(chart, [site]).toLowerCase()}?`}
        options={CONDITIONS[chart].map((value) => ({ value, label: value }))}
        selected={condition ? [condition] : []}
        onToggle={setCondition}
      />
      <Field label="Note" hint="Optional." autoCapitalize="sentences" maxLength={500} value={note} onChangeText={setNote} />
      <ErrorNote error={add.error} />
      <Button
        label="Mark on the chart"
        busy={add.isPending}
        disabled={!condition}
        onPress={() =>
          add.mutate({ id, patientId, chartKind: chart, site, condition, note: note.trim() || null }, { onSuccess: onSaved })
        }
      />
    </>
  );
}

function CurrentConditions({ conditions }: { conditions: ChartCondition[] }) {
  const remove = useOperation<{ id: string }>('remove_condition');
  const confirm = (condition: ChartCondition) =>
    Alert.alert('Remove from the chart?', nameCondition(condition), [
      { text: 'Keep it', style: 'cancel' },
      { text: 'Remove', style: 'destructive', onPress: () => remove.mutate({ id: condition.id }) },
    ]);
  return (
    <View style={styles.section}>
      <Text variant="heading">Marked now</Text>
      {conditions.length === 0 && <Text color={colors.muted}>Nothing yet.</Text>}
      <ErrorNote error={remove.error} />
      {conditions.length > 0 && (
        <List>
          {conditions.map((condition) => (
            <Row
              key={condition.id}
              title={nameCondition(condition)}
              {...(condition.note && { detail: condition.note })}
              trailing={
                <Button
                  compact
                  label="Remove"
                  kind="soft"
                  disabled={remove.isPending}
                  onPress={() => confirm(condition)}
                />
              }
            />
          ))}
        </List>
      )}
    </View>
  );
}

const styles = StyleSheet.create({ section: { gap: space.md } });
