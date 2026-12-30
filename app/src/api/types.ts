// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import type { DoctorHours, Roles, TimeOff } from '@clinic/shared';

export interface Session {
  deviceId: string;
  audience: 'staff' | 'patient';
  user: Roles & { id: string; name: string; phone: string; specialty: string | null };
  /** True until this person accepts the current terms and privacy policy. */
  termsPending: boolean;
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

export interface LegalDocument {
  id: string;
  kind: 'terms' | 'privacy';
  version: number;
  title: string;
  /** Paragraphs split by blank lines; a line starting with "## " is a heading. */
  body: string;
  publishedAt: string;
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

export type Gender = 'female' | 'male' | 'other';

export interface PatientDetails {
  fullName: string;
  phone: string | null;
  birthYear: number | null;
  gender: Gender | null;
  allergies: string[];
  whatsappOk: boolean;
}

export interface Patient extends PatientDetails {
  id: string;
  archived: boolean;
  version: number;
}

export interface Doctor {
  id: string;
  name: string;
  specialty: string;
  hours: DoctorHours[];
  /** Now or still to come. */
  timeOff: TimeOff[];
}

export interface AuditEntry {
  seq: number;
  action: string;
  at: string;
  byName: string | null;
  /** The staff member or patient the change was made to. */
  aboutName: string | null;
}
