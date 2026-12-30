// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import {
  type Answer,
  describeSites,
  type FormField,
  formatReading,
  type Reading,
  READINGS,
  type ReadingName,
  type TreatmentStatus,
} from '@clinic/shared';
import type { MedicalHistory, Treatment, Visit } from '@/api/types';
import { formatDate, formatFullDate } from '@/ui/format';

export const TREATMENT_STATUS: Record<TreatmentStatus, string> = {
  proposed: 'Not agreed yet',
  active: 'Going on',
  finished: 'Finished',
  stopped: 'Stopped',
};

export const nameTreatment = ({ title, chartKind, sites }: Pick<Treatment, 'title' | 'chartKind' | 'sites'>) =>
  [title, describeSites(chartKind, sites)].filter(Boolean).join(', ');

export const describeProgress = ({ sessionsDone, sessionsPlanned }: Pick<Treatment, 'sessionsDone' | 'sessionsPlanned'>) =>
  `${sessionsDone} of ${sessionsPlanned} ${sessionsPlanned === 1 ? 'visit' : 'visits'} done`;

function describeAnswer(field: FormField, answer: Answer): string {
  if (field.type === 'date') return formatFullDate(String(answer));
  if (field.type === 'number' && field.unit) return `${answer} ${field.unit}`;
  if (typeof answer === 'boolean') return answer ? 'Yes' : 'No';
  return Array.isArray(answer) ? answer.join(', ') : String(answer);
}

/** What was filled in, in the order of the form. Questions left empty are skipped. */
export function filledIn({ fields, answers, readings }: Pick<Visit, 'fields' | 'answers' | 'readings'>): { key: string; label: string; value: string }[] {
  return fields.flatMap((field) => {
    const answer = answers[field.key];
    const value =
      field.type === 'reading'
        ? formatReading(field.reading, readings)
        : answer === undefined
          ? null
          : describeAnswer(field, answer);
    return value === null ? [] : [{ key: field.key, label: field.label, value }];
  });
}

/** The one line that tells visits apart in a list. A bare "6 of 10" would not say what it measures. */
export function describeVisit(visit: Visit): string | undefined {
  if (visit.work.length > 0) return visit.work.map(({ title }) => title).join(', ');
  const [first] = filledIn(visit);
  if (!first) return undefined;
  return Object.hasOwn(visit.answers, first.key) ? first.value : `${first.label}: ${first.value}`;
}

/** For a list: the first thing that was filled in, and when. */
export function describeHistory({ fields, answers }: MedicalHistory, savedOn: string | null, today: string): string {
  if (!answers || !savedOn) return 'Not filled in yet';
  const [first] = filledIn({ fields, answers, readings: [] });
  return [first?.value, formatDate(savedOn, today)].filter(Boolean).join(' · ');
}

export interface ReadingPoint {
  visitId: string;
  date: string;
  readings: Reading[];
}

export const READING_NAMES = Object.keys(READINGS) as ReadingName[];

/** Every time this was measured, the latest first. */
export function readingHistory(name: ReadingName, visits: readonly Visit[]): ReadingPoint[] {
  return visits
    .filter(({ readings }) => formatReading(name, readings) !== null)
    .map(({ id, date, readings }) => ({ visitId: id, date, readings }));
}
