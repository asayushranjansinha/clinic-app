// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import { normalisePhone } from '@clinic/shared';
import { z } from 'zod';
import { signedInSchema } from '../sessions/sessions.schemas.ts';

/** Accepts the ways people type an Indian mobile number and stores one form of it. */
const phone = z.string().transform((value, ctx) => {
  const normalised = normalisePhone(value);
  if (normalised) return normalised;
  ctx.addIssue({ code: 'custom', message: 'Enter a 10-digit Indian mobile number.' });
  return z.NEVER;
});
const code = z.string().regex(/^\d{6}$/, 'Enter the 6-digit code.');
const deviceName = z.string().trim().min(1).max(80);

export const loginBody = z.object({
  phone,
  password: z.string().min(1).max(200),
  code: code.optional(),
  deviceName,
});
export const codeBody = z.object({ phone });
export const verifyBody = z.object({ phone, code, deviceName });
export const refreshBody = z.object({ refreshToken: z.string().max(200) });

export const codeSentReply = z.object({ resendAfterSeconds: z.number() });
export const loginReply = z.discriminatedUnion('step', [
  codeSentReply.extend({ step: z.literal('code') }),
  signedInSchema.extend({ step: z.literal('done') }),
]);
export const okReply = z.object({ ok: z.literal(true) });

export type LoginInput = z.output<typeof loginBody>;
export type VerifyInput = z.output<typeof verifyBody>;
export type LoginReply = z.infer<typeof loginReply>;
