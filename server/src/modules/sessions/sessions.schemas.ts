// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import { z } from 'zod';

export const audienceSchema = z.enum(['staff', 'patient']);

export const sessionSchema = z.object({
  deviceId: z.string(),
  audience: audienceSchema,
  user: z.object({
    id: z.string(),
    name: z.string(),
    phone: z.string(),
    specialty: z.string().nullable(),
    isOwner: z.boolean(),
    isDoctor: z.boolean(),
    isReception: z.boolean(),
  }),
  /** True until this person accepts the current terms and privacy policy. */
  termsPending: z.boolean(),
});

export const signedInSchema = z.object({
  session: sessionSchema,
  tokens: z.object({ accessToken: z.string(), refreshToken: z.string() }),
});

export type Audience = z.infer<typeof audienceSchema>;
export type Session = z.infer<typeof sessionSchema>;
export type SignedIn = z.infer<typeof signedInSchema>;
export type Tokens = SignedIn['tokens'];
