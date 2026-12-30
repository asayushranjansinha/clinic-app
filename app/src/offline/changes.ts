// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import type { Answers, AppointmentStatus, Medicine, PaymentMode, Reading } from '@clinic/shared';
import type { PatientDetails, Slot } from '@/api/types';

/** Changes that can be made without internet, with what each one carries to the server. */
export interface OfflineInputs {
  add_patient: { id: string; details: PatientDetails };
  update_patient: { id: string; version: number; archived: boolean; details: PatientDetails };
  book_appointment: {
    id: string;
    patientId: string;
    doctorId: string;
    when: Slot | { kind: 'now' };
    reason: string | null;
    urgent: boolean;
  };
  set_appointment_status: { id: string; version: number; status: AppointmentStatus };
  set_appointment_urgent: { id: string; version: number; urgent: boolean };
  save_visit: {
    id: string;
    /** 0 for notes that were never saved. */
    version: number;
    patientId: string;
    appointmentId: string | null;
    answers: Answers;
    readings: Reading[];
    notes: string | null;
    patientSummary: string | null;
    returnBy: string | null;
    work: { treatmentId: string; workDone: string | null }[];
    finish: boolean;
  };
  issue_prescription: {
    id: string;
    patientId: string;
    visitId: string;
    /** Empty takes back the prescription it replaces. */
    items: Medicine[];
    advice: string | null;
    replacesId: string | null;
  };
  take_payment: { id: string; patientId: string; amount: number; mode: PaymentMode; billId: string | null };
}

export type OfflineType = keyof OfflineInputs;

/** One change as it is kept on the phone until the server has answered. */
export type Change = {
  [Type in OfflineType]: {
    /** Also the request's id, so sending it twice cannot save it twice. */
    id: string;
    type: Type;
    input: OfflineInputs[Type];
    /** Whose change it is, for people to read. */
    about: string;
    /** Milliseconds on the phone's clock. */
    madeAt: number;
    /** Why the clinic could not save it. Null while it waits to be sent. */
    problem: string | null;
  };
}[OfflineType];

const TYPES: Record<OfflineType, true> = {
  add_patient: true,
  update_patient: true,
  book_appointment: true,
  set_appointment_status: true,
  set_appointment_urgent: true,
  save_visit: true,
  issue_prescription: true,
  take_payment: true,
};

export const worksOffline = (type: string): type is OfflineType => Object.hasOwn(TYPES, type);
