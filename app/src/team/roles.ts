// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import { type Roles, specialtyName } from '@clinic/shared';

/** For example "Owner, General physician". */
export function describeRoles(person: Roles & { specialty: string | null }): string {
  return [
    person.isOwner && 'Owner',
    person.isDoctor && (person.specialty ? specialtyName(person.specialty) : 'Doctor'),
    person.isReception && 'Reception',
  ]
    .filter(Boolean)
    .join(', ');
}
