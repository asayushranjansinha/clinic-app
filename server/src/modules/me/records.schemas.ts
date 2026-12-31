// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import { z } from 'zod';
import { billSchema, receiptSchema } from '../billing/billing.schemas.ts';
import { prescriptionSchema, treatmentSchema, visitSchema } from '../clinical/clinical.schemas.ts';
import { historySchema, saveHistoryInput } from '../clinical/history.schemas.ts';
import { newFileFields, patientFileSchema } from '../files/files.schemas.ts';

export const saveMyHistoryInput = saveHistoryInput.omit({ patientId: true }).extend({ personId: z.uuid() });
export const acceptEstimateInput = z.object({
  id: z.uuid(),
  version: z.int(),
  /** The price the patient read and agreed to, in paise. */
  price: z.int(),
});
export const removeMyFileInput = z.object({ id: z.uuid() });
export const deleteLoginInput = z.object({});
export const myFileFields = newFileFields.omit({ visitId: true });

/** A visit as its patient sees it. The doctor's own notes and answers have no field here, so they cannot slip in. */
const myPastVisit = visitSchema.pick({ id: true, date: true, returnBy: true, patientSummary: true, readings: true }).extend({
  doctor: visitSchema.shape.doctor,
  work: z.array(z.object({ treatmentId: z.string(), title: z.string(), sessionNo: z.number() })),
});
const myTreatment = treatmentSchema.omit({ patientId: true, specialty: true });

export const myRecordReply = z.object({
  today: z.string(),
  /** Finished ones, the latest first. The summary and readings stay empty until the doctor shares them. */
  visits: z.array(myPastVisit),
  treatments: z.array(myTreatment),
  prescriptions: z.array(prescriptionSchema),
  /** Printed on prescriptions. */
  allergies: z.array(z.string()),
});

export const myAccountReply = z.object({
  today: z.string(),
  due: z.number(),
  advance: z.number(),
  bills: z.array(billSchema.omit({ patientId: true, cancelReason: true })),
  receipts: z.array(receiptSchema.pick({ id: true, kind: true, amount: true, mode: true, at: true, bills: true })),
  /** Where to pay by UPI, when the clinic set it up. */
  upiId: z.string().nullable(),
  /** Whether the clinic takes payments inside the app. */
  paysOnline: z.boolean(),
});

const myFile = patientFileSchema.omit({ visitId: true, addedBy: true, shared: true }).extend({
  /** Whether it was added from this login, not by the clinic. */
  mine: z.boolean(),
  /** For someone who chose the wrong picture. */
  canRemove: z.boolean(),
});
export const myFilesReply = z.object({ files: z.array(myFile) });
export const myHistoryReply = historySchema.omit({ saved: true }).extend({
  savedOn: z.string().nullable(),
});

export type MyRecord = z.infer<typeof myRecordReply>;
export type MyAccount = z.infer<typeof myAccountReply>;
export type MyFile = z.infer<typeof myFile>;
export type MyHistory = z.infer<typeof myHistoryReply>;
