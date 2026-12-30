// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import type { Prescription } from '@clinic/shared';
import { AppError } from '../../common/errors.ts';
import { clinicNow } from '../../db/clinic-time.ts';
import type { Pool } from '../../db/pool.ts';
import { findPatient } from '../patients/patients.repository.ts';
import type { Condition, LatestPrescription, Setup, Treatment, Visit } from './clinical.schemas.ts';
import { listConditions } from './conditions.repository.ts';
import { findHistory } from './history.repository.ts';
import type { History } from './history.schemas.ts';
import { listPatientFiles } from '../files/files.repository.ts';
import type { PatientFile } from '../files/files.schemas.ts';
import * as prescriptionStore from './prescriptions.repository.ts';
import { findVisitForm, listServices } from './setups.repository.ts';
import { listTreatments } from './treatments.repository.ts';
import { findReturnDay, listVisits } from './visits.repository.ts';

/** Years of visits for almost everyone, while one reply stays small. */
const RECORD_VISITS = 60;

/** Everything a doctor needs to know about a patient, on one screen. */
export async function getRecord(
  db: Pool,
  patientId: string,
): Promise<{
  today: string;
  visits: Visit[];
  treatments: Treatment[];
  conditions: Condition[];
  prescriptions: Prescription[];
  files: PatientFile[];
  history: History;
}> {
  if (!(await findPatient(db, patientId))) throw new AppError('not_found', 'We could not find that patient.');
  const [{ today }, visits, treatments, conditions, prescriptions, files, history] = await Promise.all([
    clinicNow(db),
    listVisits(db, patientId, RECORD_VISITS),
    listTreatments(db, patientId),
    listConditions(db, patientId),
    prescriptionStore.listPrescriptions(db, patientId),
    listPatientFiles(db, patientId),
    findHistory(db, patientId),
  ]);
  return { today, visits, treatments, conditions, prescriptions, files, history: history! };
}

/** The newest prescription, for printing. */
export async function getLatestPrescription(db: Pool, patientId: string): Promise<LatestPrescription> {
  if (!(await findPatient(db, patientId))) throw new AppError('not_found', 'We could not find that patient.');
  const [latest] = await prescriptionStore.listPrescriptions(db, patientId);
  if (!latest?.items.length) return { prescription: null, returnBy: null };
  return { prescription: latest, returnBy: await findReturnDay(db, latest.visitId) };
}

/** The form, services and chart of a doctor's specialty, with what this doctor usually prescribes. */
export async function getSetup(db: Pool, doctor: { id: string; specialty: string | null }): Promise<Setup> {
  const [form, services, prescriptionSets, usualMedicines] = await Promise.all([
    findVisitForm(db, doctor.specialty),
    listServices(db, doctor.specialty),
    prescriptionStore.listTemplates(db, doctor.id),
    prescriptionStore.listUsualMedicines(db, doctor.id),
  ]);
  const chartKind = services.find((service) => service.chartKind !== 'none')?.chartKind ?? 'none';
  return { fields: form?.fields ?? [], chartKind, services, prescriptionSets, usualMedicines };
}
