// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import { z } from 'zod';

export const auditQuery = z.object({
  before: z.coerce.number().int().optional(),
  limit: z.coerce.number().int().min(1).max(100).default(50),
});

export const auditEntrySchema = z.object({
  seq: z.number(),
  action: z.string(),
  at: z.date(),
  byName: z.string().nullable(),
  /** The person the change was made to. */
  aboutName: z.string().nullable(),
});

export const auditReply = z.object({ entries: z.array(auditEntrySchema) });

export type AuditListItem = z.infer<typeof auditEntrySchema>;
