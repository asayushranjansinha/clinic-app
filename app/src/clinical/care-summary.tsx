// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import { formatReading, READINGS } from '@clinic/shared';
import { useRouter } from 'expo-router';
import { ClipboardPlus, NotebookPen, ScanLine } from 'lucide-react-native';
import { type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { useRecord, useSetup } from '@/api/queries';
import { PatientFiles } from '@/files/patient-files';
import { Button } from '@/ui/button';
import { Chip } from '@/ui/chip';
import { NotSaved, Pending } from '@/ui/feedback';
import { formatDate } from '@/ui/format';
import { List, Row } from '@/ui/list';
import { Text } from '@/ui/text';
import { colors, space } from '@/ui/theme';
import { describeProgress, describeVisit, nameTreatment, READING_NAMES, readingHistory, TREATMENT_STATUS } from './describe';

/** What a doctor needs before seeing a patient: treatments, readings, conditions and past notes. */
export function CareSummary({ patientId, canAdd }: { patientId: string; canAdd: boolean }) {
  const router = useRouter();
  const record = useRecord(patientId);
  const setup = useSetup();
  if (!record.data || !setup.data) {
    const retry = () => void Promise.all([record.refetch(), setup.refetch()]);
    return <Pending error={record.error ?? setup.error} onRetry={retry} />;
  }
  const { today, visits, treatments, conditions, files, incomplete } = record.data;
  const readings = READING_NAMES.map((name) => ({ name, history: readingHistory(name, visits) })).filter(
    ({ history }) => history.length > 0,
  );
  const params = { id: patientId };
  return (
    <>
      {incomplete && <NotSaved what="Earlier notes and treatments are" />}
      <Section title="Treatments" isEmpty={treatments.length === 0}>
        {treatments.map((treatment) => (
          <Row
            key={treatment.id}
            title={nameTreatment(treatment)}
            detail={describeProgress(treatment)}
            trailing={
              <Chip
                label={TREATMENT_STATUS[treatment.status]}
                tone={treatment.status === 'active' ? 'highlight' : 'neutral'}
              />
            }
            onPress={() =>
              router.push({
                pathname: '/patients/[id]/treatments/[treatmentId]',
                params: { ...params, treatmentId: treatment.id },
              })
            }
          />
        ))}
      </Section>
      {canAdd && (
        <Button
          label="Plan a treatment"
          kind="soft"
          icon={ClipboardPlus}
          onPress={() => router.push({ pathname: '/patients/[id]/treatments/new', params })}
        />
      )}
      {readings.length > 0 && (
        <Section title="Health readings">
          {readings.map(({ name, history }) => (
            <Row
              key={name}
              title={formatReading(name, history[0]!.readings) ?? ''}
              detail={`${READINGS[name].label}, ${formatDate(history[0]!.date, today)}`}
              onPress={() => router.push({ pathname: '/patients/[id]/readings/[name]', params: { ...params, name } })}
            />
          ))}
        </Section>
      )}
      {(setup.data.chartKind !== 'none' || conditions.length > 0) && (
        <List>
          <Row
            icon={ScanLine}
            title="Lasting conditions"
            detail={conditions.length === 0 ? 'None marked' : `${conditions.length} marked on the chart`}
            onPress={() => router.push({ pathname: '/patients/[id]/chart', params })}
          />
        </List>
      )}
      <PatientFiles patientId={patientId} files={files} today={today} canAdd={canAdd} />
      <Section title="Visit notes" isEmpty={visits.length === 0}>
        {visits.map((visit) => (
          <Row
            key={visit.id}
            title={formatDate(visit.date, today)}
            detail={[visit.doctor.name, describeVisit(visit)].filter(Boolean).join(' · ')}
            {...(!visit.finished && { trailing: <Chip label="Not finished" tone="neutral" /> })}
            onPress={() =>
              router.push({ pathname: '/patients/[id]/visits/[visitId]', params: { ...params, visitId: visit.id } })
            }
          />
        ))}
      </Section>
      {canAdd && (
        <Button
          label="Write visit notes"
          kind="soft"
          icon={NotebookPen}
          onPress={() => router.push({ pathname: '/patients/[id]/visits/write', params })}
        />
      )}
    </>
  );
}

function Section({ title, isEmpty = false, children }: { title: string; isEmpty?: boolean; children: ReactNode }) {
  return (
    <View style={styles.section}>
      <Text variant="heading">{title}</Text>
      {isEmpty ? <Text color={colors.muted}>None yet.</Text> : <List>{children}</List>}
    </View>
  );
}

const styles = StyleSheet.create({ section: { gap: space.md } });
