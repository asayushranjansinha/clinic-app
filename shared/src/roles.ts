// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

export interface Roles {
  isOwner: boolean;
  isDoctor: boolean;
  isReception: boolean;
}

type Role = 'owner' | 'doctor' | 'reception';

/**
 * Who may do what. The server enforces this table; the app uses it only to decide
 * what to show. An owner who is not a doctor deliberately has no clinical access.
 */
const PERMISSIONS = {
  'patients.manage': ['reception', 'doctor', 'owner'],
  'schedule.manage': ['reception', 'doctor', 'owner'],
  'clinical.read': ['doctor'],
  'clinical.write': ['doctor'],
  'prescriptions.print': ['reception', 'doctor', 'owner'],
  'payments.take': ['reception', 'doctor', 'owner'],
  'payments.adjust': ['owner'],
  'cash.close': ['reception', 'owner'],
  'reports.view': ['owner'],
  'recovery.view': ['owner'],
  'staff.manage': ['owner'],
  'settings.manage': ['owner'],
  'audit.view': ['owner'],
} as const satisfies Record<string, readonly Role[]>;

export type Permission = keyof typeof PERMISSIONS;

export function can(roles: Roles, permission: Permission): boolean {
  const allowed: readonly Role[] = PERMISSIONS[permission];
  return (
    (roles.isOwner && allowed.includes('owner')) ||
    (roles.isDoctor && allowed.includes('doctor')) ||
    (roles.isReception && allowed.includes('reception'))
  );
}

/** Who runs the front desk, and so hears what patients do in the app. */
export const runsDesk = (roles: Roles) => roles.isReception || roles.isOwner;

export function isStaff(roles: Roles): boolean {
  return roles.isOwner || roles.isDoctor || roles.isReception;
}
