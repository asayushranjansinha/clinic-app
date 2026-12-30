// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import { RELATIONS, type Relation } from '@clinic/shared';
import { z } from 'zod';
import { patientSchema } from '../patients/patients.schemas.ts';

export const relationSchema = z.enum(Object.keys(RELATIONS) as [Relation, ...Relation[]]);

export const accessInput = z.object({ patientId: z.uuid() });
export const linkInput = z.object({
  /** The record the person made in the app. */
  fromId: z.uuid(),
  /** The clinic's own record of the same patient. */
  toId: z.uuid(),
});

export const accessParams = z.object({ id: z.uuid() });

export const accessSchema = z.object({
  /** The number the person signs in with. */
  phone: z.string(),
  /** Who this patient is to that person. */
  relation: relationSchema,
  confirmed: z.object({ on: z.string(), byName: z.string() }).nullable(),
});
export const accessReply = z.object({
  /** Null when no login can open this record. */
  access: accessSchema.nullable(),
  /** The clinic's records that may be of the same patient. Only for one not confirmed yet. */
  sameAs: z.array(patientSchema),
});

const waiting = z.object({
  patient: z.object({ id: z.string(), fullName: z.string(), birthYear: z.number().nullable() }),
  phone: z.string(),
  relation: relationSchema,
});
export const requestsReply = z.object({
  /** People from the app nobody has confirmed yet, the newest first. */
  people: z.array(waiting),
  /** Visits asked for in the app that wait for an answer, the soonest first. */
  visits: z.array(
    z.object({
      id: z.string(),
      date: z.string(),
      startsAt: z.string(),
      tokenNo: z.number().nullable(),
      patientName: z.string(),
      doctorName: z.string(),
    }),
  ),
});

export type Access = z.infer<typeof accessSchema>;
export type AccessReply = z.infer<typeof accessReply>;
export type Requests = z.infer<typeof requestsReply>;
