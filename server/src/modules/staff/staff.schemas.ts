// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import { isStaff } from '@clinic/shared';
import { z } from 'zod';
import { phoneSchema } from '../../common/schemas.ts';

const password = z.string().min(10, 'Use at least 10 characters.').max(200);

const profile = z
  .object({
    name: z.string().trim().min(1).max(100),
    isOwner: z.boolean(),
    isDoctor: z.boolean(),
    isReception: z.boolean(),
    specialty: z.string().trim().min(1).nullable().default(null),
    registrationNo: z.string().trim().min(1).nullable().default(null),
  })
  .refine(isStaff, 'Choose at least one role.')
  .refine((s) => !s.isDoctor || (s.specialty && s.registrationNo), 'A doctor needs a specialty and registration number.');

export const addStaffInput = z.object({ id: z.uuid(), phone: phoneSchema, password, profile });
export const updateStaffInput = z.object({ id: z.uuid(), version: z.int(), active: z.boolean(), profile });
export const resetPasswordInput = z.object({ id: z.uuid(), password });
export const signOutDeviceInput = z.object({ deviceId: z.uuid() });

export const staffMemberSchema = z.object({
  id: z.string(),
  name: z.string(),
  phone: z.string(),
  isOwner: z.boolean(),
  isDoctor: z.boolean(),
  isReception: z.boolean(),
  specialty: z.string().nullable(),
  registrationNo: z.string().nullable(),
  active: z.boolean(),
  version: z.number(),
  devices: z.array(z.object({ id: z.string(), name: z.string(), lastSeenAt: z.string() })),
});
export const staffReply = z.object({ staff: z.array(staffMemberSchema) });

export type StaffProfile = z.output<typeof profile>;
export type StaffMember = z.infer<typeof staffMemberSchema>;
