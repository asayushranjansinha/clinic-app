// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import { MEDICINE_FOOD, MEDICINE_TIMES, type MedicineFood, type MedicineTime, READINGS, type ReadingName } from '@clinic/shared';
import { z } from 'zod';
import { patientFileSchema } from '../files/files.schemas.ts';

const text = (max: number) => z.string().trim().min(1).max(max);
const day = z.iso.date();
const chartKind = z.enum(['none', 'teeth', 'body']);
const treatmentStatus = z.enum(['proposed', 'active', 'finished', 'stopped']);
const readingName = z.enum(Object.keys(READINGS) as [ReadingName, ...ReadingName[]]);

const answer = z.union([z.string(), z.number(), z.boolean(), z.array(z.string())]);
const answers = z.record(z.string(), answer);
const reading = z.object({ type: z.string(), value: z.number() });

const fieldBase = z.object({ key: z.string(), label: z.string() });
const formField = z.discriminatedUnion('type', [
  fieldBase.extend({ type: z.literal('text'), long: z.boolean().optional() }),
  fieldBase.extend({
    type: z.literal('number'),
    unit: z.string().optional(),
    min: z.number().optional(),
    max: z.number().optional(),
  }),
  fieldBase.extend({ type: z.literal('yes_no') }),
  fieldBase.extend({ type: z.literal('choice'), options: z.array(z.string()) }),
  fieldBase.extend({ type: z.literal('choices'), options: z.array(z.string()) }),
  fieldBase.extend({ type: z.literal('date') }),
  fieldBase.extend({ type: z.literal('reading'), reading: readingName }),
]);

export const saveVisitInput = z.object({
  id: z.uuid(),
  /** Zero for a visit that was not saved before. */
  version: z.int().min(0),
  patientId: z.uuid(),
  appointmentId: z.uuid().nullable(),
  answers,
  readings: z.array(reading).max(40),
  /** Only doctors ever see this. */
  notes: text(5000).nullable(),
  /** Written for the patient. */
  patientSummary: text(5000).nullable(),
  returnBy: day.nullable(),
  work: z.array(z.object({ treatmentId: z.uuid(), workDone: text(1000).nullable() })).max(20),
  finish: z.boolean(),
});

const plan = {
  sessionsPlanned: z.int().min(1).max(100),
  gapDays: z.int().min(1).max(365).nullable(),
};
export const addTreatmentInput = z.object({
  id: z.uuid(),
  patientId: z.uuid(),
  serviceId: z.uuid(),
  sites: z.array(z.string()).max(32),
  /** In paise. */
  price: z.int().min(0).max(100_000_000),
  ...plan,
  /** Whether the patient has already said yes to the plan and its price. */
  agreed: z.boolean(),
});
export const changeTreatmentInput = z.object({ id: z.uuid(), version: z.int(), ...plan });
export const treatmentStatusInput = z.object({ id: z.uuid(), version: z.int(), status: treatmentStatus });
export const addConditionInput = z.object({
  id: z.uuid(),
  patientId: z.uuid(),
  chartKind,
  site: z.string(),
  condition: z.string(),
  note: text(500).nullable(),
});
export const removeConditionInput = z.object({ id: z.uuid() });

const medicine = z
  .object({
    name: text(120),
    dose: text(60),
    times: z.array(z.enum(Object.keys(MEDICINE_TIMES) as [MedicineTime, ...MedicineTime[]])).max(5),
    food: z.enum(Object.keys(MEDICINE_FOOD) as [MedicineFood, ...MedicineFood[]]),
    days: z.int().min(1).max(365).nullable(),
    note: text(200).nullable(),
  })
  .refine(({ times, note }) => times.length > 0 || note !== null, 'Say when to take each medicine.');
const medicines = z.array(medicine).max(30);

export const issuePrescriptionInput = z.object({
  id: z.uuid(),
  patientId: z.uuid(),
  visitId: z.uuid(),
  /** Empty takes back the prescription it replaces. */
  items: medicines,
  advice: text(2000).nullable(),
  /** The visit's prescription as the doctor saw it, or null when there was none. */
  replacesId: z.uuid().nullable(),
});
export const addTemplateInput = z.object({ id: z.uuid(), name: text(60), items: medicines.min(1) });
export const removeTemplateInput = z.object({ id: z.uuid() });

const person = z.object({ id: z.string(), name: z.string() });
export const prescriptionSchema = z.object({
  id: z.string(),
  visitId: z.string(),
  doctor: person.extend({ specialty: z.string().nullable(), registrationNo: z.string().nullable() }),
  issuedOn: z.string(),
  items: medicines,
  advice: z.string().nullable(),
});
const templateSchema = z.object({ id: z.string(), name: z.string(), items: medicines });
/** All that reception needs to print, and nothing else from the record. */
export const latestPrescriptionReply = z.object({
  prescription: prescriptionSchema.nullable(),
  returnBy: z.string().nullable(),
});
export const visitSchema = z.object({
  id: z.string(),
  version: z.number(),
  patientId: z.string(),
  appointmentId: z.string().nullable(),
  doctor: person,
  date: z.string(),
  finished: z.boolean(),
  /** The questions as they were asked that day. */
  fields: z.array(formField),
  answers,
  readings: z.array(reading),
  notes: z.string().nullable(),
  patientSummary: z.string().nullable(),
  returnBy: z.string().nullable(),
  work: z.array(
    z.object({
      treatmentId: z.string(),
      title: z.string(),
      sessionNo: z.number(),
      workDone: z.string().nullable(),
    }),
  ),
});
export const treatmentSchema = z.object({
  id: z.string(),
  version: z.number(),
  patientId: z.string(),
  /** Whose work this is. Only doctors of the same specialty move it forward. */
  specialty: z.string().nullable(),
  title: z.string(),
  chartKind,
  sites: z.array(z.string()),
  price: z.number(),
  sessionsPlanned: z.number(),
  /** Counts finished visits only. */
  sessionsDone: z.number(),
  gapDays: z.number().nullable(),
  status: treatmentStatus,
  startedOn: z.string().nullable(),
  doctor: person,
});
export const conditionSchema = z.object({
  id: z.string(),
  chartKind,
  site: z.string(),
  condition: z.string(),
  note: z.string().nullable(),
});
export const recordReply = z.object({
  today: z.string(),
  visits: z.array(visitSchema),
  treatments: z.array(treatmentSchema),
  conditions: z.array(conditionSchema),
  /** The current one of each visit, the latest first. */
  prescriptions: z.array(prescriptionSchema),
  /** The newest first. */
  files: z.array(patientFileSchema),
});
export const setupReply = z.object({
  fields: z.array(formField),
  chartKind,
  services: z.array(
    z.object({
      id: z.string(),
      title: z.string(),
      price: z.number(),
      sessions: z.number(),
      gapDays: z.number().nullable(),
      chartKind,
    }),
  ),
  /** The doctor's own sets of medicines. */
  prescriptionSets: z.array(templateSchema),
  /** What this doctor prescribes, the most used first. */
  usualMedicines: z.array(medicine),
});
export const patientParams = z.object({ id: z.uuid() });

export type SaveVisitInput = z.output<typeof saveVisitInput>;
export type AddTreatmentInput = z.output<typeof addTreatmentInput>;
export type Visit = z.infer<typeof visitSchema>;
export type Treatment = z.infer<typeof treatmentSchema>;
export type PrescriptionTemplate = z.infer<typeof templateSchema>;
export type LatestPrescription = z.infer<typeof latestPrescriptionReply>;
export type Condition = z.infer<typeof conditionSchema>;
export type Setup = z.infer<typeof setupReply>;
