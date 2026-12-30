// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import { FILE_KINDS, type FileKind, type FileType } from '@clinic/shared';
import { z } from 'zod';

const kind = z.enum(Object.keys(FILE_KINDS) as [FileKind, ...FileKind[]]);
const title = z.string().trim().max(120);

/** The form fields sent along with a file. An empty title is left out. */
export const newFileFields = z.object({
  id: z.uuid(),
  kind,
  title: title.default(''),
  visitId: z.uuid().optional(),
});
export const newLogoFields = z.object({ id: z.uuid() });

export const updateFileInput = z.object({ id: z.uuid(), kind, title });
export const shareFileInput = z.object({ id: z.uuid(), shared: z.boolean() });
export const removeFileInput = z.object({ id: z.uuid() });

export const fileParams = z.object({ id: z.uuid() });
export const uploadReply = z.object({ id: z.string() });

export const patientFileSchema = z.object({
  id: z.string(),
  visitId: z.string().nullable(),
  kind,
  title: z.string().nullable(),
  type: z.enum(['image/jpeg', 'image/png', 'application/pdf'] satisfies FileType[]),
  addedOn: z.string(),
  addedBy: z.object({ id: z.string(), name: z.string() }),
  /** Whether the patient can open it. */
  shared: z.boolean(),
});

export type NewFileFields = z.output<typeof newFileFields>;
export type PatientFile = z.infer<typeof patientFileSchema>;
