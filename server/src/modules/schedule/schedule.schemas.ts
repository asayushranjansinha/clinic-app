// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import { minutesBetween } from '@clinic/shared';
import { z } from 'zod';

const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Choose a time.');
const day = z.iso.date();
const bookingMode = z.enum(['time', 'token']);

/** Hours as they were when the person opened them. */
const seenHours = z.object({ id: z.uuid(), version: z.int() });

/** Sets the same hours on several days, in place of the ones being changed. */
export const saveHoursInput = z
  .object({
    doctorId: z.uuid(),
    replaces: z.array(seenHours).max(7),
    weekdays: z
      .array(z.int().min(0).max(6))
      .min(1, 'Choose at least one day.')
      .refine((days) => new Set(days).size === days.length, 'Choose each day once.'),
    opensAt: time,
    closesAt: time,
    bookingMode,
    slotMinutes: z.int().min(5).max(240),
    maxTokens: z.int().min(1).max(500).nullable(),
  })
  .refine((h) => h.closesAt > h.opensAt, 'The end must be later than the start.')
  .refine((h) => minutesBetween(h.opensAt, h.closesAt) >= h.slotMinutes, 'These hours are too short for one visit.')
  .refine((h) => (h.bookingMode === 'token') === (h.maxTokens !== null), 'Enter how many tokens to give.');

export const removeHoursInput = z.object({ doctorId: z.uuid(), hours: z.array(seenHours).min(1).max(7) });

export const addTimeOffInput = z
  .object({
    id: z.uuid(),
    doctorId: z.uuid(),
    firstDay: day,
    lastDay: day,
    fromTime: time.nullable(),
    toTime: time.nullable(),
    reason: z.string().trim().min(1).max(100).nullable(),
  })
  .refine((off) => off.lastDay >= off.firstDay, 'The last day must not be before the first.')
  .refine(
    ({ fromTime, toTime, firstDay, lastDay }) =>
      (!fromTime && !toTime) || (fromTime && toTime && toTime > fromTime && firstDay === lastDay),
    'The end must be later than the start.',
  );

/** Zero means on time again. */
export const setDelayInput = z.object({ doctorId: z.uuid(), minutes: z.int().min(0).max(240) });

export const removeTimeOffInput = z.object({ id: z.uuid() });

export const hoursSchema = z.object({
  id: z.string(),
  version: z.number(),
  weekday: z.number(),
  opensAt: z.string(),
  closesAt: z.string(),
  bookingMode,
  slotMinutes: z.number(),
  maxTokens: z.number().nullable(),
});
export const timeOffSchema = z.object({
  id: z.string(),
  firstDay: z.string(),
  lastDay: z.string(),
  fromTime: z.string().nullable(),
  toTime: z.string().nullable(),
  reason: z.string().nullable(),
});
/** How far behind a doctor is, for visits that start before `until`. */
export const delaySchema = z.object({ minutes: z.number(), until: z.string() });
export const doctorSchema = z.object({
  id: z.string(),
  name: z.string(),
  specialty: z.string(),
  /** Printed on prescriptions. */
  registrationNo: z.string().nullable(),
  hours: z.array(hoursSchema),
  /** Now or still to come. */
  timeOff: z.array(timeOffSchema),
  /** Set by staff while today's session runs late. */
  delay: delaySchema.nullable(),
});
export const doctorsReply = z.object({
  /** Today's date at the clinic, whatever the phone's timezone. */
  today: z.string(),
  doctors: z.array(doctorSchema),
});

export type NewHours = Pick<
  z.output<typeof saveHoursInput>,
  'opensAt' | 'closesAt' | 'bookingMode' | 'slotMinutes' | 'maxTokens'
>;
export type NewTimeOff = z.output<typeof addTimeOffInput>;
export type Hours = z.infer<typeof hoursSchema>;
export type TimeOff = z.infer<typeof timeOffSchema>;
export type Delay = z.infer<typeof delaySchema>;
export type Doctor = z.infer<typeof doctorSchema>;
