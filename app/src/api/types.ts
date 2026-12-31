// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import type {
  Answers,
  AppointmentStatus,
  BookingMode,
  ChartKind,
  DoctorHours,
  FileKind,
  FileType,
  FormField,
  Medicine,
  PaymentMode,
  Prescription,
  Reading,
  Relation,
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
  /** Changes whenever the logo does. Null without one. */
  logoId: string | null;
  /** Everyone in it is made up, and one fixed code signs anyone in. */
  demo: boolean;
}

/** What the owner can change about the clinic. */
export interface ClinicSettings extends Clinic {
  /** Where patients pay by UPI, such as "clinic@bank". */
  upiId: string | null;
  /** Hours before a visit until which patients can change it in the app. */
  changeNoticeHours: number;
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
  /** Printed on prescriptions. */
  registrationNo: string | null;
  hours: DoctorHours[];
  /** Now or still to come. */
  timeOff: TimeOff[];
  /** Set while today's session runs late, for visits that start before `until`. */
  delay: { minutes: number; until: string } | null;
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
  /** What was asked for, while a booking made on this phone waits for internet. */
  unconfirmed?: 'time' | 'token' | 'now';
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
  /** Whether the patient can read the advice and readings. */
  shared: boolean;
}

/** What a patient told about their health, on the clinic's form. */
export interface MedicalHistory {
  /** The version of the patient's details, to send back with a change. */
  version: number;
  fields: FormField[];
  /** Null until someone filled it in, which is not the same as having no health problems. */
  answers: Answers | null;
  allergies: string[];
}

export interface ChartCondition {
  id: string;
  chartKind: ChartKind;
  site: string;
  condition: string;
  note: string | null;
}

/** A photo, scan or document in a patient's record. */
export interface PatientFile {
  id: string;
  visitId: string | null;
  kind: FileKind;
  title: string | null;
  type: FileType;
  addedOn: string;
  addedBy: { id: string; name: string };
  /** Whether the patient can open it. */
  shared: boolean;
}

export interface PatientRecord {
  today: string;
  /** The latest first. */
  visits: Visit[];
  treatments: Treatment[];
  conditions: ChartCondition[];
  /** The current one of each visit, the latest first. */
  prescriptions: Prescription[];
  /** The newest first. */
  files: PatientFile[];
  /** Null when the phone has no saved copy. */
  history: (MedicalHistory & { saved: { on: string; id: string; name: string } | null }) | null;
  /** Set when the phone has no saved copy, so earlier history may exist. */
  incomplete?: true;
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
  prescriptionSets: PrescriptionSet[];
  /** What this doctor prescribes, the most used first. */
  usualMedicines: Medicine[];
}

/** Medicines a doctor often gives together. */
export interface PrescriptionSet {
  id: string;
  name: string;
  items: Medicine[];
}

/** The newest prescription of a patient, for printing. */
export interface LatestPrescription {
  prescription: Prescription | null;
  returnBy: string | null;
}

export interface BillLine {
  title: string;
  quantity: number;
  amount: number;
  serviceId: string | null;
  treatmentId: string | null;
}

/** What a patient was charged. Every amount is in paise. */
export interface Bill {
  id: string;
  version: number;
  number: string;
  patientId: string;
  issuedOn: string;
  lines: BillLine[];
  discount: number;
  /** After the discount. */
  total: number;
  paid: number;
  cancelled: boolean;
  cancelReason: string | null;
}

/** Money that came in or was given back. */
export interface Receipt {
  id: string;
  kind: 'payment' | 'refund';
  amount: number;
  mode: PaymentMode;
  at: string;
  byName: string;
  /** Numbers of the bills it paid. */
  bills: string[];
  note: string | null;
  cancelReason: string | null;
}

export interface Account {
  today: string;
  due: number;
  /** Paid in, but not used by a bill yet. */
  advance: number;
  /** The part of the advance that can go back the way it was paid online. */
  onlineAdvance: number;
  bills: Bill[];
  receipts: Receipt[];
  unbilled: { id: string; title: string; price: number }[];
  /** Set when the phone has no saved copy, so the balance is not known. */
  incomplete?: true;
}

export interface CashClose {
  expected: number;
  counted: number;
  note: string | null;
  byName: string;
  at: string;
}

export interface CashDay {
  today: string;
  date: string;
  received: number;
  givenBack: number;
  closed: CashClose | null;
  /** Recent earlier days whose cash was not counted, or changed after the count. */
  uncounted: string[];
}

export interface Collections {
  today: string;
  date: string;
  received: Record<PaymentMode, number>;
  givenBack: Record<PaymentMode, number>;
  billed: number;
  /** What all patients together owe now. */
  totalDue: number;
  byStaff: { name: string; amount: number }[];
  receipts: (Receipt & { patientId: string; patientName: string })[];
  closed: CashClose | null;
}

/** Who can open a patient's record in the app. */
export interface AccessPage {
  access: {
    phone: string;
    relation: Relation;
    confirmed: { on: string; byName: string } | null;
  } | null;
  /** The clinic's own records that may be of the same patient. */
  sameAs: Patient[];
}

/** What people asked for in the app and nobody has answered yet. */
export interface Requests {
  people: { patient: Pick<Patient, 'id' | 'fullName' | 'birthYear'>; phone: string; relation: Relation }[];
  visits: {
    id: string;
    date: string;
    startsAt: string;
    tokenNo: number | null;
    patientName: string;
    doctorName: string;
  }[];
}

export type FollowUpAction = 'called' | 'messaged' | 'snoozed' | 'not_returning' | 'reopened';

/** Why the clinic should get in touch with someone. `since` is the day it became true. */
export type LostReason =
  | {
      kind: 'treatment';
      since: string;
      title: string;
      sessionsDone: number;
      sessionsPlanned: number;
      doctorId: string;
      doctorName: string;
    }
  | { kind: 'missed' | 'check_up'; since: string; doctorId: string; doctorName: string }
  | { kind: 'dues'; since: string; amount: number };

export interface FollowUp {
  action: FollowUpAction;
  note: string | null;
  snoozeUntil: string | null;
  on: string;
  byName: string;
}

export interface LostPerson {
  patient: Pick<Patient, 'id' | 'fullName' | 'phone' | 'whatsappOk'>;
  /** The main one first. */
  reasons: LostReason[];
  standing: 'to_contact' | 'contacted' | 'snoozed' | 'not_returning' | 'settled';
  lastFollowUp: FollowUp | null;
}

export interface Recovery {
  today: string;
  people: LostPerson[];
  /** What getting in touch led to in the last `days`. */
  results: { days: number; contacted: number; cameBack: number; received: number };
}

export interface PatientRecovery extends LostPerson {
  today: string;
  /** The latest first. */
  history: FollowUp[];
}
