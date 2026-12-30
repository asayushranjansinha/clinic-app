// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import { CONDITIONS, isSiteOf, nextTreatmentStatuses, type TreatmentStatus } from '@clinic/shared';
import { AppError } from '../../common/errors.ts';
import type { Queryable } from '../../db/pool.ts';
import { operation } from '../operations/operation.ts';
import { findPatient } from '../patients/patients.repository.ts';
import {
  addConditionInput,
  addTreatmentInput,
  changeTreatmentInput,
  removeConditionInput,
  type Treatment,
  treatmentStatusInput,
} from './clinical.schemas.ts';
import * as conditions from './conditions.repository.ts';
import { findService } from './setups.repository.ts';
import * as treatments from './treatments.repository.ts';

export const addTreatment = operation({
  permission: 'clinical.write',
  input: addTreatmentInput,
  async run({ tx, session, audit }, input) {
    await requirePatient(tx, input.patientId);
    const service = await findService(tx, input.serviceId);
    if (!service) throw new AppError('not_found', 'The clinic no longer offers this. Please choose another.');
    const { title, chartKind } = service;
    const isMarked = input.sites.every((site) => isSiteOf(chartKind, site));
    if (!isMarked || new Set(input.sites).size !== input.sites.length) {
      throw new AppError('invalid_input', 'Please mark the places on the chart again.');
    }
    const after = await treatments.insertTreatment(tx, input, { title, chartKind, doctorId: session.user.id });
    await audit({ action: 'treatment.added', entity: 'patient', entityId: input.patientId, after });
    return { id: input.id };
  },
});

/** More or fewer sessions than first planned. The agreed price stays as it was. */
export const changeTreatment = operation({
  permission: 'clinical.write',
  input: changeTreatmentInput,
  async run({ tx, audit }, input) {
    const before = await requireUnchanged(tx, input.id, input.version);
    if (input.sessionsPlanned < before.sessionsDone) {
      throw new AppError('invalid_input', `${before.sessionsDone} sessions are already done. Plan at least that many.`);
    }
    const after = await treatments.changePlan(tx, input);
    await audit({ action: 'treatment.changed', entity: 'patient', entityId: before.patientId, before, after });
    return {};
  },
});

export const setTreatmentStatus = operation({
  permission: 'clinical.write',
  input: treatmentStatusInput,
  async run({ tx, session, audit }, { id, version, status }) {
    const before = await requireUnchanged(tx, id, version);
    if (!nextTreatmentStatuses(before.status).includes(status)) {
      throw new AppError('conflict', 'This treatment has already moved on. Go back and check it.');
    }
    const after = await treatments.setTreatmentStatus(tx, id, { status, userId: session.user.id });
    await audit({ action: ACTION[status], entity: 'patient', entityId: before.patientId, before, after });
    return {};
  },
});

export const addCondition = operation({
  permission: 'clinical.write',
  input: addConditionInput,
  async run({ tx, session, audit }, input) {
    await requirePatient(tx, input.patientId);
    if (!isSiteOf(input.chartKind, input.site) || !CONDITIONS[input.chartKind].includes(input.condition)) {
      throw new AppError('invalid_input', 'Please choose a place and a condition from the chart.');
    }
    await conditions.insertCondition(tx, { ...input, recordedBy: session.user.id });
    await audit({ action: 'condition.added', entity: 'patient', entityId: input.patientId, after: input });
    return { id: input.id };
  },
});

export const removeCondition = operation({
  permission: 'clinical.write',
  input: removeConditionInput,
  async run({ tx, audit }, { id }) {
    const removed = await conditions.removeCondition(tx, id);
    if (!removed) throw new AppError('not_found', 'This was already removed from the chart.');
    await audit({ action: 'condition.removed', entity: 'patient', entityId: removed.patientId, before: removed });
    return {};
  },
});

const ACTION: Record<TreatmentStatus, string> = {
  proposed: 'treatment.proposed',
  active: 'treatment.started',
  finished: 'treatment.finished',
  stopped: 'treatment.stopped',
};

async function requirePatient(tx: Queryable, id: string): Promise<void> {
  if (!(await findPatient(tx, id))) throw new AppError('not_found', 'We could not find that patient.');
}

async function requireUnchanged(tx: Queryable, id: string, version: number): Promise<Treatment> {
  const found = await treatments.lockTreatment(tx, id);
  if (!found) throw new AppError('not_found', 'We could not find that treatment.');
  if (found.version !== version) {
    throw new AppError('conflict', 'Someone else just changed this treatment. Check it and try again.');
  }
  return found;
}
