// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import type {
  Answers,
  AppointmentStatus,
  BookingMode,
  ChartKind,
  DoctorHours,
  FormField,
  Reading,
  Roles,
  TimeOff,
  TreatmentStatus,
} from '@clinic/shared';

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

/** What the owner can change about the clinic. */
export interface ClinicSettings extends Clinic {
  /** Where patients pay by UPI, such as "clinic@bank". */
  upiId: string | null;
  version: number;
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

export interface Appointment {
  id: string;
  version: number;
  status: AppointmentStatus;
  date: string;
  /** For a token, the start and end of the session. */
  startsAt: string;
  endsAt: string;
  tokenNo: number | null;
  walkIn: boolean;
  urgent: boolean;
  reason: string | null;
  arrivedAt: string | null;
  doctor: { id: string; name: string };
  patient: Pick<Patient, 'id' | 'fullName' | 'phone' | 'birthYear' | 'gender' | 'allergies'>;
}

/** What can still be booked in one stretch of a doctor's day. */
export interface OpenSession {
  hoursId: string;
  opensAt: string;
  closesAt: string;
  bookingMode: BookingMode;
  times: string[];
  tokensLeft: number;
}

/** A time or token picked for a visit. */
export type Slot = { kind: 'time'; date: string; time: string } | { kind: 'token'; date: string; hoursId: string };

export interface AuditEntry {
  seq: number;
  action: string;
  at: string;
  byName: string | null;
  /** The staff member or patient the change was made to. */
  aboutName: string | null;
}

export interface Treatment {
  id: string;
  version: number;
  patientId: string;
  /** Whose work this is. Only doctors of the same specialty move it forward. */
  specialty: string | null;
  title: string;
  chartKind: ChartKind;
  sites: string[];
  /** In paise. */
  price: number;
  sessionsPlanned: number;
  /** Counts finished visits only. */
  sessionsDone: number;
  gapDays: number | null;
  status: TreatmentStatus;
  startedOn: string | null;
  doctor: { id: string; name: string };
}

/** What a doctor wrote about one visit. */
export interface Visit {
  id: string;
  version: number;
  patientId: string;
  appointmentId: string | null;
  doctor: { id: string; name: string };
  date: string;
  finished: boolean;
  /** The questions as they were asked that day. */
  fields: FormField[];
  answers: Answers;
  readings: Reading[];
  notes: string | null;
  patientSummary: string | null;
  returnBy: string | null;
  work: { treatmentId: string; title: string; sessionNo: number; workDone: string | null }[];
}

export interface ChartCondition {
  id: string;
  chartKind: ChartKind;
  site: string;
  condition: string;
  note: string | null;
}

export interface PatientRecord {
  today: string;
  /** The latest first. */
  visits: Visit[];
  treatments: Treatment[];
  conditions: ChartCondition[];
}

export interface Service {
  id: string;
  title: string;
  price: number;
  sessions: number;
  gapDays: number | null;
  chartKind: ChartKind;
}

/** A service on the clinic's price list. */
export interface PricedService extends Service {
  specialty: string;
  /** False when the clinic stopped offering it. */
  active: boolean;
  version: number;
}

/** What the signed-in doctor's specialty asks, offers and draws. */
export interface Setup {
  fields: FormField[];
  chartKind: ChartKind;
  services: Service[];
}
