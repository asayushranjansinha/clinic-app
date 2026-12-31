// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import type { Prescription } from '@clinic/shared';
import { AppError } from '../../common/errors.ts';
import { violates } from '../../db/violations.ts';
import { dropNews, queueDocumentNews } from '../notifications/notifications.service.ts';
import { operation } from '../operations/operation.ts';
import { addTemplateInput, issuePrescriptionInput, removeTemplateInput } from './clinical.schemas.ts';
import * as prescriptions from './prescriptions.repository.ts';
import { lockVisit } from './visits.repository.ts';

/** Issues a prescription for the doctor's own visit. A correction replaces the one before it. */
export const issuePrescription = operation({
  permission: 'clinical.write',
  input: issuePrescriptionInput,
  async run({ tx, session, at, audit }, { id, patientId, visitId, items, advice, replacesId }) {
    const visit = await lockVisit(tx, visitId);
    if (!visit || visit.patientId !== patientId) throw new AppError('not_found', 'We could not find that visit.');
    if (visit.doctor.id !== session.user.id) {
      throw new AppError('not_allowed', `Only ${visit.doctor.name} can prescribe for this visit.`);
    }
    const before = await prescriptions.findCurrent(tx, visitId);
    if ((before?.id ?? null) !== replacesId) {
      throw new AppError('conflict', 'This visit already has a newer prescription. Open it to see what is new.');
    }
    if (items.length === 0 && !before?.items.length) {
      throw new AppError('invalid_input', 'Add at least one medicine.');
    }
    await prescriptions.insertPrescription(tx, { id, visitId, doctorId: session.user.id, items, advice, replacesId, at });
    // The one before may have been written only seconds ago.
    if (before) await dropNews(tx, before.id);
    if (items.length > 0) await queueDocumentNews(tx, patientId, id);
    await audit({
      action: items.length === 0 ? 'prescription.withdrawn' : before?.items.length ? 'prescription.replaced' : 'prescription.issued',
      entity: 'patient',
      entityId: patientId,
      before: before && summaryOf(before),
      after: { id, visitId, items, advice },
    });
    return {};
  },
});

/** Keeps a set of medicines under a name, for the doctor who made it. */
export const addTemplate = operation({
  permission: 'clinical.write',
  input: addTemplateInput,
  async run({ tx, session, audit }, input) {
    try {
      await prescriptions.insertTemplate(tx, { ...input, doctorId: session.user.id });
    } catch (error) {
      if (violates(error, 'prescription_templates_name')) {
        throw new AppError('conflict', 'You already have a set with this name. Choose another name.');
      }
      throw error;
    }
    await audit({ action: 'prescription_set.added', entity: 'user', entityId: session.user.id, before: null, after: input });
    return {};
  },
});

export const removeTemplate = operation({
  permission: 'clinical.write',
  input: removeTemplateInput,
  async run({ tx, session, audit }, { id }) {
    const name = await prescriptions.removeTemplate(tx, id, session.user.id);
    if (name === null) throw new AppError('not_found', 'We could not find that set.');
    await audit({ action: 'prescription_set.removed', entity: 'user', entityId: session.user.id, before: { id, name }, after: null });
    return {};
  },
});

const summaryOf = ({ doctor: _, ...prescription }: Prescription): object => prescription;
