// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import { uuidv7 } from '@clinic/shared';
import { type Pool, type Queryable, transaction } from '../../../db/pool.ts';
import { insertEntry } from '../../audit/audit.repository.ts';
import { insertPatient, listIdentities } from '../patients.repository.ts';
import type { PatientDetails } from '../patients.schemas.ts';
import type { SheetPatient } from './patient-sheet.ts';

/** Nobody signed in does this: whoever runs the server does. */
const SYSTEM = { userId: null, deviceId: null };

export interface ImportPlan {
  fresh: SheetPatient[];
  /** Already in the clinic, or earlier in the same sheet. */
  known: SheetPatient[];
}

/** Sorts out who is new, without saving anything. */
export async function planImport(db: Queryable, patients: readonly SheetPatient[]): Promise<ImportPlan> {
  const seen = new Map<string, Identity[]>();
  const remember = (identity: Identity) => {
    const key = keyOf(identity);
    seen.set(key, [...(seen.get(key) ?? []), identity]);
  };
  (await listIdentities(db)).forEach(remember);

  const plan: ImportPlan = { fresh: [], known: [] };
  for (const patient of patients) {
    const isKnown = seen.get(keyOf(patient.details))?.some((other) => isSameAge(other, patient.details)) ?? false;
    if (!isKnown) remember(patient.details);
    plan[isKnown ? 'known' : 'fresh'].push(patient);
  }
  return plan;
}

/** Adds everyone new, or nobody if anything fails. Running it again adds nobody twice. */
export async function importPatients(pool: Pool, patients: readonly SheetPatient[]): Promise<ImportPlan> {
  return transaction(pool, async (tx) => {
    await tx.query("SELECT pg_advisory_xact_lock(hashtext('patient-import'))");
    const plan = await planImport(tx, patients);
    for (const { details } of plan.fresh) {
      const after = await insertPatient(tx, { id: uuidv7(), details, createdBy: null });
      await insertEntry(tx, SYSTEM, { action: 'patient.imported', entity: 'patient', entityId: after.id, after });
    }
    return plan;
  });
}

type Identity = Pick<PatientDetails, 'fullName' | 'phone' | 'birthYear'>;

const keyOf = ({ fullName, phone }: Identity) => `${phone ?? ''} ${fullName.toLowerCase()}`;

/** A year worked out from an age can be one off. A father and son may share both name and number. */
const isSameAge = (a: Identity, b: Identity) =>
  a.birthYear === null || b.birthYear === null || Math.abs(a.birthYear - b.birthYear) <= 1;
