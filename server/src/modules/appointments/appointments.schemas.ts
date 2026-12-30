// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import { z } from 'zod';
import { genderSchema } from '../patients/patients.schemas.ts';

const day = z.iso.date();
const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Choose a time.');
const status = z.enum(['requested', 'booked', 'arrived', 'with_doctor', 'done', 'no_show', 'cancelled']);

const atTime = z.object({ kind: z.literal('time'), date: day, time });
/** The server gives the number, so the phone only names the session. */
const withToken = z.object({ kind: z.literal('token'), date: day, hoursId: z.uuid() });
const walkIn = z.object({ kind: z.literal('now') });

export const bookInput = z.object({
  id: z.uuid(),
  patientId: z.uuid(),
  doctorId: z.uuid(),
  when: z.discriminatedUnion('kind', [atTime, withToken, walkIn]),
  reason: z.string().trim().min(1).max(200).nullable(),
  urgent: z.boolean(),
});
const seen = z.object({ id: z.uuid(), version: z.int() });
export const moveInput = seen.extend({
  doctorId: z.uuid(),
  when: z.discriminatedUnion('kind', [atTime, withToken]),
});
export const statusInput = seen.extend({ status });
export const urgentInput = seen.extend({ urgent: z.boolean() });

export const dayQuery = z.object({ date: day.optional() });
export const slotsQuery = z.object({ doctorId: z.uuid(), date: day });
export const idParams = z.object({ id: z.uuid() });

export const appointmentSchema = z.object({
  id: z.string(),
  version: z.number(),
  status,
  date: z.string(),
  /** For a token, the start and end of the session. */
  startsAt: z.string(),
  endsAt: z.string(),
  tokenNo: z.number().nullable(),
  walkIn: z.boolean(),
  urgent: z.boolean(),
  reason: z.string().nullable(),
  arrivedAt: z.string().nullable(),
  doctor: z.object({ id: z.string(), name: z.string() }),
  patient: z.object({
    id: z.string(),
    fullName: z.string(),
    phone: z.string().nullable(),
    birthYear: z.number().nullable(),
    gender: genderSchema.nullable(),
    allergies: z.array(z.string()),
  }),
});
export const dayReply = z.object({ today: z.string(), date: z.string(), appointments: z.array(appointmentSchema) });
export const appointmentReply = z.object({ today: z.string(), appointment: appointmentSchema });
export const patientVisitsReply = z.object({ today: z.string(), appointments: z.array(appointmentSchema) });

export const slotsReply = z.object({
  sessions: z.array(
    z.object({
      hoursId: z.string(),
      opensAt: z.string(),
      closesAt: z.string(),
      bookingMode: z.enum(['time', 'token']),
      /** Free times. Empty for a session with tokens. */
      times: z.array(z.string()),
      /** Tokens still to give. Zero for a session with fixed times. */
      tokensLeft: z.number(),
    }),
  ),
});

export type BookInput = z.output<typeof bookInput>;
export type Appointment = z.infer<typeof appointmentSchema>;
export type Slots = z.infer<typeof slotsReply>;
