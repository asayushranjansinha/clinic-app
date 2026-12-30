// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import { z } from 'zod';
import { sessionSchema } from '../sessions/sessions.schemas.ts';

export const legalDocumentSchema = z.object({
  id: z.string(),
  kind: z.enum(['terms', 'privacy']),
  version: z.number(),
  title: z.string(),
  body: z.string(),
  publishedAt: z.date(),
});

export const documentsReply = z.object({ documents: z.array(legalDocumentSchema) });
export const acceptBody = z.object({ documentIds: z.array(z.uuid()).min(1).max(10) });
export const acceptReply = z.object({ session: sessionSchema });

export type LegalDocument = z.infer<typeof legalDocumentSchema>;
