// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import { SPECIALTIES } from '@clinic/shared';
import { z } from 'zod';
import { phoneSchema } from '../../common/schemas.ts';

export const clinicSchema = z.object({
  name: z.string(),
  phone: z.string(),
  address: z.string(),
  specialties: z.array(z.string()),
  /** Changes whenever the logo does, so phones know when to fetch it again. */
  logoId: z.string().nullable(),
  /** A trial clinic. The app then asks for the invite code instead of promising a message. */
  demo: z.boolean(),
});

/** What the owner can change, with the version to send back. */
export const clinicSettingsSchema = clinicSchema.extend({
  upiId: z.string().nullable(),
  /** Until how long before a visit patients can move or cancel it in the app. */
  changeNoticeHours: z.number(),
  version: z.number(),
});

const details = z.object({
  name: z.string().trim().min(1).max(100),
  phone: phoneSchema,
  address: z.string().trim().max(300),
  upiId: z
    .string()
    .trim()
    .regex(/^[\w.-]{2,64}@[A-Za-z][A-Za-z0-9.-]{1,63}$/, 'Check the UPI ID. It looks like clinic@bank.')
    .nullable(),
  changeNoticeHours: z.int().min(0, 'Choose from 0 to 72 hours.').max(72, 'Choose from 0 to 72 hours.'),
});
const specialty = z.string().refine((key) => Object.hasOwn(SPECIALTIES, key), 'Choose a specialty from the list.');

export const updateClinicInput = z.object({ version: z.int(), details });
export const setSpecialtiesInput = z.object({
  version: z.int(),
  specialties: z.array(specialty).min(1, 'Choose at least one specialty.'),
});

export type Clinic = z.infer<typeof clinicSchema>;
export type ClinicSettings = z.infer<typeof clinicSettingsSchema>;
export type ClinicDetails = z.output<typeof details>;
