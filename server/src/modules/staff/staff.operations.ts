// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import { normalisePhone } from '@clinic/shared';
import { AppError } from '../../common/errors.ts';
import { hashPassword } from '../../common/passwords.ts';
import type { Queryable } from '../../db/pool.ts';
import { operation } from '../operations/operation.ts';
import { revokeAllDevices, revokeDevice } from '../sessions/sessions.repository.ts';
import * as staff from './staff.repository.ts';
import { addStaffInput, resetPasswordInput, signOutDeviceInput, updateStaffInput } from './staff.schemas.ts';

export const addStaff = operation({
  permission: 'staff.manage',
  input: addStaffInput,
  async run({ tx, session, audit }, { id, password, profile, ...input }) {
    const phone = normalisePhone(input.phone);
    if (!phone) throw new AppError('invalid_input', 'Enter a 10-digit Indian mobile number.');
    const passwordHash = await hashPassword(password);
    const added = await staff.insertStaff(tx, { id, phone, passwordHash, profile, createdBy: session.user.id });
    if (!added) throw new AppError('conflict', 'Someone on the staff already uses this phone number.');
    await audit({ action: 'staff.added', entity: 'user', entityId: added.id, after: added });
    return { id: added.id };
  },
});

export const updateStaff = operation({
  permission: 'staff.manage',
  input: updateStaffInput,
  async run({ tx, audit }, { id, version, active, profile }) {
    const before = await requireStaff(tx, id);
    if (before.version !== version) {
      throw new AppError('conflict', 'Someone else changed this person. Check the new details and try again.');
    }
    const after = await staff.updateStaff(tx, id, { profile, active });
    // Without an active owner, nobody could ever manage staff again.
    if (!(await staff.hasActiveOwner(tx))) {
      throw new AppError('conflict', 'The clinic must keep at least one active owner.');
    }
    if (!active) await revokeAllDevices(tx, id);
    const action = active === before.active ? 'staff.updated' : active ? 'staff.switched_on' : 'staff.switched_off';
    await audit({ action, entity: 'user', entityId: id, before, after });
    return { version: after.version };
  },
});

export const resetStaffPassword = operation({
  permission: 'staff.manage',
  input: resetPasswordInput,
  async run({ tx, audit }, { id, password }) {
    await requireStaff(tx, id);
    await staff.setPassword(tx, id, await hashPassword(password));
    // Whoever knew the old password must not stay signed in.
    await revokeAllDevices(tx, id);
    await audit({ action: 'staff.password_reset', entity: 'user', entityId: id });
    return {};
  },
});

export const signOutDevice = operation({
  permission: 'staff.manage',
  input: signOutDeviceInput,
  async run({ tx, audit }, { deviceId }) {
    if (!(await revokeDevice(tx, deviceId))) throw new AppError('not_found', 'That phone is already signed out.');
    await audit({ action: 'device.signed_out', entity: 'device', entityId: deviceId });
    return {};
  },
});

async function requireStaff(tx: Queryable, id: string): Promise<staff.StaffRow> {
  const found = await staff.lockStaff(tx, id);
  if (!found) throw new AppError('not_found', 'That staff member does not exist.');
  return found;
}
