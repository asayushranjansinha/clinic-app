// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import { AppError } from '../../common/errors.ts';
import { clinicNow } from '../../db/clinic-time.ts';
import type { Pool } from '../../db/pool.ts';
import { findPatient } from '../patients/patients.repository.ts';
import type { Condition, Setup, Treatment, Visit } from './clinical.schemas.ts';
import { listConditions } from './conditions.repository.ts';
import { findVisitForm, listServices } from './setups.repository.ts';
import { listTreatments } from './treatments.repository.ts';
import { listVisits } from './visits.repository.ts';

/** Years of visits for almost everyone, while one reply stays small. */
const RECORD_VISITS = 60;

/** Everything a doctor needs to know about a patient, on one screen. */
export async function getRecord(
  db: Pool,
  patientId: string,
): Promise<{ today: string; visits: Visit[]; treatments: Treatment[]; conditions: Condition[] }> {
  if (!(await findPatient(db, patientId))) throw new AppError('not_found', 'We could not find that patient.');
  const [{ today }, visits, treatments, conditions] = await Promise.all([
    clinicNow(db),
    listVisits(db, patientId, RECORD_VISITS),
    listTreatments(db, patientId),
    listConditions(db, patientId),
  ]);
  return { today, visits, treatments, conditions };
}

/** The form, services and chart of a doctor's specialty. */
export async function getSetup(db: Pool, specialty: string | null): Promise<Setup> {
  const [form, services] = await Promise.all([findVisitForm(db, specialty), listServices(db, specialty)]);
  const chartKind = services.find((service) => service.chartKind !== 'none')?.chartKind ?? 'none';
  return { fields: form?.fields ?? [], chartKind, services };
}
