// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import type { Roles } from '@clinic/shared';

export interface Session {
  deviceId: string;
  audience: 'staff' | 'patient';
  user: Roles & { id: string; name: string; phone: string; specialty: string | null };
}

export interface Tokens {
  accessToken: string;
  refreshToken: string;
}

export interface SignedIn {
  session: Session;
  tokens: Tokens;
}

export interface CodeSent {
  resendAfterSeconds: number;
}

export type StaffLoginReply = ({ step: 'code' } & CodeSent) | ({ step: 'done' } & SignedIn);

export interface Clinic {
  name: string;
  phone: string;
  address: string;
  specialties: string[];
}

export interface StaffMember extends Roles {
  id: string;
  name: string;
  phone: string;
  specialty: string | null;
  registrationNo: string | null;
  active: boolean;
  version: number;
  devices: { id: string; name: string; lastSeenAt: string }[];
}

export interface AuditEntry {
  seq: number;
  action: string;
  at: string;
  byName: string | null;
  /** The person the change was made to. */
  aboutName: string | null;
}
