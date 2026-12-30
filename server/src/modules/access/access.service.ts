// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import { AppError } from '../../common/errors.ts';
import type { Pool } from '../../db/pool.ts';
import { findPatient } from '../patients/patients.repository.ts';
import * as store from './access.repository.ts';
import type { AccessReply, Requests } from './access.schemas.ts';

const LOOKALIKES = 10;
const REQUESTS = 100;

export async function getAccess(db: Pool, patientId: string): Promise<AccessReply> {
  if (!(await findPatient(db, patientId))) throw new AppError('not_found', 'We could not find that patient.');
  const access = await store.findAccess(db, patientId);
  if (!access || access.confirmed) return { access, sameAs: [] };
  const ids = await store.findLookalikes(db, patientId, LOOKALIKES);
  const found = await Promise.all(ids.map((id) => findPatient(db, id)));
  return { access, sameAs: found.filter((patient) => patient !== null) };
}

export async function getRequests(db: Pool): Promise<Requests> {
  const [people, visits] = await Promise.all([
    store.listUnconfirmed(db, REQUESTS),
    store.listRequestedVisits(db, REQUESTS),
  ]);
  return { people, visits };
}
