// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import { z } from 'zod';
import { AppError } from '../../common/errors.ts';
import type { Queryable } from '../../db/pool.ts';
import { CLINIC_ID } from '../clinic/clinic.repository.ts';
import { operation } from '../operations/operation.ts';
import { dropNews, queueDocumentNews } from '../notifications/notifications.service.ts';
import * as files from './files.repository.ts';
import { removeFileInput, shareFileInput, updateFileInput } from './files.schemas.ts';

export const updateFile = operation({
  permission: 'clinical.write',
  input: updateFileInput,
  async run({ tx, audit }, { id, kind, title }) {
    const { patientId, ...before } = await requireFile(tx, id);
    const after = { ...before, kind, title: title || null };
    await files.updateDetails(tx, id, after.kind, after.title);
    await audit({ action: 'file.changed', entity: 'patient', entityId: patientId, before: { id, ...before }, after: { id, ...after } });
    return {};
  },
});

/** Lets the patient open a file, or hides it from them again. */
export const shareFile = operation({
  permission: 'clinical.write',
  input: shareFileInput,
  async run({ tx, audit }, { id, shared }) {
    const { patientId, shared: before } = await requireFile(tx, id);
    if (before === shared) return {};
    await files.setShared(tx, id, shared);
    if (patientId && shared) await queueDocumentNews(tx, patientId, id);
    else await dropNews(tx, id);
    const action = shared ? 'file.shared' : 'file.unshared';
    await audit({ action, entity: 'patient', entityId: patientId, before: { id, shared: before }, after: { id, shared } });
    return {};
  },
});

/** Takes a file out of the record. It is kept on the server, because records are never deleted. */
export const removeFile = operation({
  permission: 'clinical.write',
  input: removeFileInput,
  async run({ tx, audit }, { id }) {
    const { patientId, ...before } = await requireFile(tx, id);
    await files.archive(tx, id);
    await dropNews(tx, id);
    await audit({ action: 'file.removed', entity: 'patient', entityId: patientId, before: { id, ...before }, after: null });
    return {};
  },
});

export const removeLogo = operation({
  permission: 'settings.manage',
  input: z.object({}),
  async run({ tx, audit }) {
    const before = await files.replaceLogo(tx, null);
    if (before) {
      await audit({ action: 'clinic.logo_removed', entity: 'clinic', entityId: CLINIC_ID, before: { id: before }, after: null });
    }
    return {};
  },
});

async function requireFile(tx: Queryable, id: string): Promise<files.FileDetails> {
  const file = await files.lockPatientFile(tx, id);
  if (!file) throw new AppError('not_found', 'We could not find that file.');
  return file;
}
