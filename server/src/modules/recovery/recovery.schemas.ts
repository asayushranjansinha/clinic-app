// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import { z } from 'zod';

const day = z.iso.date();
const action = z.enum(['called', 'messaged', 'snoozed', 'not_returning', 'reopened']);

export const patientParams = z.object({ id: z.uuid() });
export const recordFollowUpInput = z
  .object({
    id: z.uuid(),
    patientId: z.uuid(),
    action,
    note: z.string().trim().min(1).max(300).nullable(),
    snoozeUntil: day.nullable(),
  })
  .refine((one) => (one.action === 'snoozed') === (one.snoozeUntil !== null), 'Choose a day to be reminded.');

/** Why the clinic should get in touch. `since` is the day it became true. */
export const reasonSchema = z.discriminatedUnion('kind', [
  z.object({
    kind: z.literal('treatment'),
    since: z.string(),
    title: z.string(),
    sessionsDone: z.number(),
    sessionsPlanned: z.number(),
    doctorId: z.string(),
    doctorName: z.string(),
  }),
  z.object({ kind: z.literal('missed'), since: z.string(), doctorId: z.string(), doctorName: z.string() }),
  z.object({ kind: z.literal('check_up'), since: z.string(), doctorId: z.string(), doctorName: z.string() }),
  z.object({ kind: z.literal('dues'), since: z.string(), amount: z.number() }),
]);
const standing = z.enum(['to_contact', 'contacted', 'snoozed', 'not_returning', 'settled']);

export const followUpSchema = z.object({
  action,
  note: z.string().nullable(),
  snoozeUntil: z.string().nullable(),
  /** The clinic's date on that day. */
  on: z.string(),
  byName: z.string(),
});
const personSchema = z.object({
  patient: z.object({
    id: z.string(),
    fullName: z.string(),
    phone: z.string().nullable(),
    whatsappOk: z.boolean(),
  }),
  /** The main one first. */
  reasons: z.array(reasonSchema),
  standing,
  lastFollowUp: followUpSchema.nullable(),
});

export const recoveryReply = z.object({
  today: z.string(),
  people: z.array(personSchema),
  /** What getting in touch led to lately. */
  results: z.object({
    days: z.number(),
    contacted: z.number(),
    cameBack: z.number(),
    received: z.number(),
  }),
});
export const patientRecoveryReply = personSchema.extend({ today: z.string(), history: z.array(followUpSchema) });

export type Reason = z.infer<typeof reasonSchema>;
export type Standing = z.infer<typeof standing>;
export type FollowUp = z.infer<typeof followUpSchema>;
export type LostPerson = z.infer<typeof personSchema>;
export type Recovery = z.infer<typeof recoveryReply>;
export type PatientRecovery = z.infer<typeof patientRecoveryReply>;
export type NewFollowUp = z.output<typeof recordFollowUpInput>;
