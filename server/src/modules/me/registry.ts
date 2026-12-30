// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import type { Change } from '../operations/operation.ts';
import * as people from './people.operations.ts';
import * as records from './records.operations.ts';
import * as visits from './visits.operations.ts';

/** Every change a patient can make, by the name the app sends. */
export const patientOperations = new Map<string, Change<any>>([
  ['add_person', people.addPerson],
  ['update_person', people.updatePerson],
  ['remove_person', people.removePerson],
  ['book_visit', visits.bookVisit],
  ['move_visit', visits.moveVisit],
  ['cancel_visit', visits.cancelVisit],
  ['save_history', records.saveMyHistory],
  ['accept_estimate', records.acceptEstimate],
  ['remove_file', records.removeMyFile],
  ['delete_login', records.deleteLogin],
]);
