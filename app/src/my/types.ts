// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import type { AppointmentStatus, Relation } from '@clinic/shared';
import type { Doctor, Gender } from '@/api/types';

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

export interface Queue {
  /** People to be seen before this patient. */
  ahead: number;
  /** The number with the doctor now, for doctors who use tokens. */
  nowSeeing: number | null;
  /** A guess, as "HH:MM". Null once the patient is with the doctor. */
  expectedAt: string | null;
}
