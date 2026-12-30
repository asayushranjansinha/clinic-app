// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import { AppError } from '../../common/errors.ts';
import { clinicNow } from '../../db/clinic-time.ts';
import type { Pool } from '../../db/pool.ts';
import * as recovery from './recovery.repository.ts';
import { sortReasons, standingOf } from './recovery.rules.ts';
import type { LostPerson, PatientRecovery, Recovery } from './recovery.schemas.ts';

const RESULT_DAYS = 30;
/** A payment months after a call was hardly caused by it. */
const CREDIT_DAYS = 60;
const HISTORY = 50;

/** Everyone to contact, and those who may still answer. Anyone put off or not coming back is left out. */
export async function getRecovery(db: Pool): Promise<Recovery> {
  const [{ today }, candidates, results] = await Promise.all([
    clinicNow(db),
    recovery.listCandidates(db),
    recovery.sumResults(db, { days: RESULT_DAYS, creditDays: CREDIT_DAYS }),
  ]);
  const people = candidates
    .map((candidate) => toPerson(candidate, today))
    .filter(({ standing }) => standing === 'to_contact' || standing === 'contacted');
  return { today, people, results: { days: RESULT_DAYS, ...results } };
}

export async function getPatientRecovery(db: Pool, patientId: string): Promise<PatientRecovery> {
  const [{ today }, candidate, history] = await Promise.all([
    clinicNow(db),
    recovery.findCandidate(db, patientId),
    recovery.listFollowUps(db, patientId, HISTORY),
  ]);
  if (!candidate) throw new AppError('not_found', 'We could not find that patient.');
  return { today, ...toPerson(candidate, today), history };
}

function toPerson({ patient, reasons, latest }: recovery.Candidate, today: string): LostPerson {
  return { patient, reasons: sortReasons(reasons), standing: standingOf(reasons, latest, today), lastFollowUp: latest };
}
