// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import type { AppointmentStatus, Prescription, Relation } from '@clinic/shared';
import type { Account, Doctor, Gender, MedicalHistory, PatientFile, Receipt, Treatment, Visit } from '@/api/types';
import type { PlainBill } from '@/money/describe';

/** Someone a login looks after: the person themselves, a child, a parent. */
export interface Person {
  id: string;
  version: number;
  fullName: string;
  relation: Relation;
  birthYear: number | null;
  gender: Gender | null;
  whatsappOk: boolean;
  /** Whether the clinic checked who this is, which opens the records. */
  confirmed: boolean;
}

export interface MyVisit {
  id: string;
  version: number;
  status: AppointmentStatus;
  date: string;
  /** For a token, the start and end of the session. */
  startsAt: string;
  endsAt: string;
  tokenNo: number | null;
  reason: string | null;
  doctor: { id: string; name: string; specialty: string | null };
  person: { id: string; fullName: string };
  /** Whether it can still be moved or cancelled in the app. */
  canChange: boolean;
}

export interface MyVisits {
  today: string;
  /** Hours before a visit until which it can be changed. */
  noticeHours: number;
  /** The latest first. */
  visits: MyVisit[];
}

export interface MyDoctors {
  today: string;
  /** The last day that can be booked. */
  lastDay: string;
  doctors: Omit<Doctor, 'registrationNo'>[];
}

/** A finished visit. The advice and readings stay empty until the doctor shares them. */
export interface PastVisit extends Pick<Visit, 'id' | 'date' | 'doctor' | 'returnBy' | 'patientSummary' | 'readings'> {
  work: { treatmentId: string; title: string; sessionNo: number }[];
}

export type MyTreatment = Omit<Treatment, 'patientId' | 'specialty'>;

/** What the clinic did for one person. */
export interface MyRecord {
  today: string;
  /** The latest first. */
  visits: PastVisit[];
  treatments: MyTreatment[];
  prescriptions: Prescription[];
  allergies: string[];
}

export interface MyAccount extends Pick<Account, 'today' | 'due' | 'advance'> {
  bills: PlainBill[];
  receipts: Pick<Receipt, 'id' | 'kind' | 'amount' | 'mode' | 'at' | 'bills'>[];
  /** Where to pay by UPI, when the clinic set it up. */
  upiId: string | null;
  /** Whether the clinic takes payments inside the app. */
  paysOnline: boolean;
}

export interface MyFile extends Pick<PatientFile, 'id' | 'kind' | 'title' | 'type' | 'addedOn'> {
  /** Whether it was added from this login, not by the clinic. */
  mine: boolean;
  canRemove: boolean;
}

export interface MyHistory extends MedicalHistory {
  savedOn: string | null;
}

export interface Queue {
  /** People to be seen before this patient. */
  ahead: number;
  /** The number with the doctor now, for doctors who use tokens. */
  nowSeeing: number | null;
  /** A guess, as "HH:MM". Null once the patient is with the doctor. */
  expectedAt: string | null;
  /** How far behind the doctor is. Zero when on time. */
  lateMinutes: number;
}
