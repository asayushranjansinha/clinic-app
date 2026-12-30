// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import { z } from 'zod';
import { phoneSchema } from '../../common/schemas.ts';

export const genderSchema = z.enum(['female', 'male', 'other']);

export const patientDetails = z.object({
  fullName: z.string().trim().min(1, 'Enter the patient’s name.').max(100),
  /** A contact number. Families often share one, and some patients have none. */
  phone: phoneSchema.nullable(),
  birthYear: z
    .int()
    .min(1900, 'Check the age.')
    .refine((year) => year <= new Date().getFullYear(), 'Check the age.')
    .nullable(),
  gender: genderSchema.nullable(),
  allergies: z.array(z.string().trim().min(1).max(60)).max(20),
  whatsappOk: z.boolean(),
});

export const addPatientInput = z.object({ id: z.uuid(), details: patientDetails });
export const updatePatientInput = z.object({ id: z.uuid(), version: z.int(), archived: z.boolean(), details: patientDetails });

export const searchBody = z.object({ text: z.string().trim().max(100).default('') });
export const patientParams = z.object({ id: z.uuid() });

export const patientSchema = z.object({
  id: z.string(),
  fullName: z.string(),
  phone: z.string().nullable(),
  birthYear: z.number().nullable(),
  gender: genderSchema.nullable(),
  allergies: z.array(z.string()),
  whatsappOk: z.boolean(),
  archived: z.boolean(),
  version: z.number(),
});
export const searchReply = z.object({
  patients: z.array(patientSchema),
  /** True when more patients match than are listed. */
  more: z.boolean(),
});
export const patientReply = z.object({
  patient: patientSchema,
  /** Other current patients with the same number. */
  sameNumber: z.array(patientSchema),
});

export type PatientDetails = z.output<typeof patientDetails>;
export type Patient = z.infer<typeof patientSchema>;
