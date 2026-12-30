// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import type { Operation } from './operation.ts';
import * as staff from './staff.ts';

/** Every change the app can request, by the name it sends. */
export const operations = new Map<string, Operation<any>>([
  ['add_staff', staff.addStaff],
  ['update_staff', staff.updateStaff],
  ['reset_staff_password', staff.resetStaffPassword],
  ['sign_out_device', staff.signOutDevice],
]);
