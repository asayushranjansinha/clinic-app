// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import { z } from 'zod';
import { relationSchema } from '../access/access.schemas.ts';
import { appointmentSchema, bookInput, moveInput } from '../appointments/appointments.schemas.ts';
import { addPatientInput, genderSchema } from '../patients/patients.schemas.ts';
import { hoursSchema, timeOffSchema } from '../schedule/schedule.schemas.ts';

const details = addPatientInput.shape.details.pick({ fullName: true, birthYear: true, gender: true, whatsappOk: true });
const seen = z.object({ id: z.uuid(), version: z.int() });
/** Walking in is for people already at the desk, so it is not offered here. */
const { when } = moveInput.shape;

export const addPersonInput = z.object({ id: z.uuid(), relation: relationSchema, details });
export const updatePersonInput = seen.extend({ relation: relationSchema, details });
export const removePersonInput = z.object({ id: z.uuid() });
export const bookVisitInput = bookInput.pick({ id: true, doctorId: true, reason: true }).extend({ personId: z.uuid(), when });
export const moveVisitInput = seen.extend({ when });
export const cancelVisitInput = seen;

export const idParams = z.object({ id: z.uuid() });
export const mySlotsQuery = z.object({ doctorId: z.uuid(), date: z.iso.date(), visitId: z.uuid().optional() });

export const personSchema = z.object({
  id: z.string(),
  version: z.number(),
  fullName: z.string(),
  relation: relationSchema,
  birthYear: z.number().nullable(),
  gender: genderSchema.nullable(),
  whatsappOk: z.boolean(),
  /** Whether the clinic opened this person's records to this login. */
  confirmed: z.boolean(),
});
export const peopleReply = z.object({ people: z.array(personSchema) });

export const myVisitSchema = appointmentSchema
  .pick({ id: true, version: true, status: true, date: true, startsAt: true, endsAt: true, tokenNo: true, reason: true })
  .extend({
    doctor: z.object({ id: z.string(), name: z.string(), specialty: z.string().nullable() }),
    person: z.object({ id: z.string(), fullName: z.string() }),
    /** Whether it can still be moved or cancelled here. Later, people call the clinic. */
    canChange: z.boolean(),
  });
export const myVisitsReply = z.object({
  today: z.string(),
  /** Hours before a visit until which it can be changed. */
  noticeHours: z.number(),
  /** The latest first. */
  visits: z.array(myVisitSchema),
});

export const myDoctorsReply = z.object({
  today: z.string(),
  /** The last day that can be booked. */
  lastDay: z.string(),
  doctors: z.array(
    z.object({
      id: z.string(),
      name: z.string(),
      specialty: z.string(),
      hours: z.array(hoursSchema),
      /** Without the reason, which is the doctor's own business. */
      timeOff: z.array(timeOffSchema.extend({ reason: z.null() })),
    }),
  ),
});

export const queueReply = z.object({
  /** Null unless the visit is today and still open. */
  queue: z
    .object({
      /** People to be seen before this patient. */
      ahead: z.number(),
      /** The number with the doctor now, for doctors who use tokens. */
      nowSeeing: z.number().nullable(),
      /** A guess, as "HH:MM". Null once the patient is with the doctor. */
      expectedAt: z.string().nullable(),
      /** How far behind the doctor is. Zero when on time. */
      lateMinutes: z.number(),
    })
    .nullable(),
});

export type NewPerson = z.output<typeof addPersonInput>;
export type Person = z.infer<typeof personSchema>;
export type MyDoctors = z.infer<typeof myDoctorsReply>;
export type MyVisit = z.infer<typeof myVisitSchema>;
export type Queue = z.infer<typeof queueReply>['queue'];
