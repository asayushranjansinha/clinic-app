// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import { describeSites, formatMoney } from '@clinic/shared';
import { CalendarDays, IndianRupee, MapPin, Repeat, Stethoscope } from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';
import type { Treatment } from '@/api/types';
import { Chip } from '@/ui/chip';
import { formatDate } from '@/ui/format';
import { List, Row } from '@/ui/list';
import { Text } from '@/ui/text';
import { space } from '@/ui/theme';
import { describeProgress, TREATMENT_STATUS } from './describe';

interface TreatmentFactsProps {
  treatment: Omit<Treatment, 'patientId' | 'specialty'>;
  today: string;
}

/** What a treatment is, how far it has come and what it costs. */
export function TreatmentFacts({ treatment, today }: TreatmentFactsProps) {
  const { title, chartKind, sites, status, price, gapDays, startedOn, doctor } = treatment;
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
    </>
  );
}

const styles = StyleSheet.create({ head: { gap: space.sm, alignItems: 'flex-start' } });
