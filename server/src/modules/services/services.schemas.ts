// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import { z } from 'zod';

const chartKind = z.enum(['none', 'teeth', 'body']);

const details = z.object({
  title: z.string().trim().min(1).max(100),
  /** In paise. */
  price: z.int().min(0).max(100_000_000),
  sessions: z.int().min(1).max(100),
  gapDays: z.int().min(1).max(365).nullable(),
  chartKind,
});

export const addServiceInput = z.object({ id: z.uuid(), specialty: z.string(), details });
export const updateServiceInput = z.object({ id: z.uuid(), version: z.int(), active: z.boolean(), details });

export const serviceSchema = z.object({
  id: z.string(),
  specialty: z.string(),
  title: z.string(),
  price: z.number(),
  sessions: z.number(),
  gapDays: z.number().nullable(),
  chartKind,
  /** False when the clinic stopped offering it. */
  active: z.boolean(),
  version: z.number(),
});
export const servicesReply = z.object({ services: z.array(serviceSchema) });

export type ServiceDetails = z.output<typeof details>;
export type Service = z.infer<typeof serviceSchema>;
