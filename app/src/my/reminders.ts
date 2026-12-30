// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import { addDays } from '@clinic/shared';
import type { MyRecord, MyVisit, PastVisit } from './types';

/** Early enough to still find a time that suits. */
const REMIND_DAYS_BEFORE = 7;
/** When a plan names no gap between visits. The clinic's own list counts with the same. */
const USUAL_GAP_DAYS = 14;
const ADVICE_DAYS = 7;

export interface NextVisitDue {
  by: string;
  /** What it is for, or null for a check-up. */
  title: string | null;
  /** Who asked for it. */
  doctorId: string;
}

/** The visit a person should book now, if any. Nothing while they already have one coming. */
export function nextVisitDue({ today, treatments, visits }: MyRecord, coming: readonly MyVisit[]): NextVisitDue | null {
  if (coming.length > 0) return null;
  const sessions = treatments
    .filter(({ status, sessionsDone, sessionsPlanned }) => status === 'active' && sessionsDone < sessionsPlanned)
    .flatMap(({ id, title, gapDays, startedOn, doctor }) => {
      const last = visits.find(({ work }) => work.some(({ treatmentId }) => treatmentId === id))?.date ?? startedOn;
      return last ? [{ by: addDays(last, gapDays ?? USUAL_GAP_DAYS), title, doctorId: doctor.id }] : [];
    });
  // Seeing a doctor again answers what they asked for at an earlier visit.
  const latestOfDoctor = visits.filter(
    ({ doctor }, index) => visits.findIndex((visit) => visit.doctor.id === doctor.id) === index,
  );
  const checkUps = latestOfDoctor.flatMap(({ returnBy, doctor }) =>
    returnBy ? [{ by: returnBy, title: null, doctorId: doctor.id }] : [],
  );
  const [first] = [...sessions, ...checkUps].sort((a, b) => a.by.localeCompare(b.by));
  return first && first.by <= addDays(today, REMIND_DAYS_BEFORE) ? first : null;
}

/** Visits of the last days whose advice the doctor shared. */
export const recentAdvice = ({ today, visits }: MyRecord): PastVisit[] =>
  visits.filter(({ date, patientSummary }) => patientSummary !== null && date > addDays(today, -ADVICE_DAYS));
