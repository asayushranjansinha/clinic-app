// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import { z } from 'zod';
import { answers, formField } from './form.schemas.ts';

export const saveHistoryInput = z.object({
  patientId: z.uuid(),
  version: z.int(),
  answers,
  newAllergies: z.array(z.string().trim().min(1).max(60)).max(20),
});

export const historySchema = z.object({
  /** The version of the patient's details, to send back with a change. */
  version: z.number(),
  fields: z.array(formField),
  /** Null until someone filled it in, which is not the same as having no health problems. */
  answers: answers.nullable(),
  allergies: z.array(z.string()),
  saved: z.object({ on: z.string(), id: z.string(), name: z.string() }).nullable(),
});

export type SaveHistoryInput = z.output<typeof saveHistoryInput>;
export type History = z.infer<typeof historySchema>;
