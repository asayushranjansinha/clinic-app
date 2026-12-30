// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import * as patients from '../patients/patients.operations.ts';
import * as staff from '../staff/staff.operations.ts';
import type { Operation } from './operation.ts';

/** Every change the app can request, by the name it sends. */
export const operations = new Map<string, Operation<any>>([
  ['add_patient', patients.addPatient],
  ['update_patient', patients.updatePatient],
  ['add_staff', staff.addStaff],
  ['update_staff', staff.updateStaff],
  ['reset_staff_password', staff.resetStaffPassword],
  ['sign_out_device', staff.signOutDevice],
]);
