// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import { z } from 'zod';
import { phoneSchema } from '../../common/schemas.ts';
import { signedInSchema } from '../sessions/sessions.schemas.ts';

const code = z.string().regex(/^\d{6}$/, 'Enter the 6-digit code.');
const deviceName = z.string().trim().min(1).max(80);

export const loginBody = z.object({
  phone: phoneSchema,
  password: z.string().min(1).max(200),
  code: code.optional(),
  deviceName,
});
export const codeBody = z.object({ phone: phoneSchema });
export const verifyBody = z.object({ phone: phoneSchema, code, deviceName });
export const refreshBody = z.object({ refreshToken: z.string().max(200) });

export const codeSentReply = z.object({ resendAfterSeconds: z.number() });
/** Codes sent in the last day, and how many may be. */
export const codeUsageReply = z.object({ sent: z.number(), limit: z.number() });
export const loginReply = z.discriminatedUnion('step', [
  codeSentReply.extend({ step: z.literal('code') }),
  signedInSchema.extend({ step: z.literal('done') }),
]);
export const okReply = z.object({ ok: z.literal(true) });

export type LoginInput = z.output<typeof loginBody>;
export type VerifyInput = z.output<typeof verifyBody>;
export type LoginReply = z.infer<typeof loginReply>;
