// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import { normalisePhone } from '@clinic/shared';
import { z } from 'zod';

/** Accepts the ways people type an Indian mobile number and stores one form of it. */
export const phoneSchema = z.string().transform((value, ctx) => {
  const normalised = normalisePhone(value);
  if (normalised) return normalised;
  ctx.addIssue({ code: 'custom', message: 'Enter a 10-digit Indian mobile number.' });
  return z.NEVER;
});
