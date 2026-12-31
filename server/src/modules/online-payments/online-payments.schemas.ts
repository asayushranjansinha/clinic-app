// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import { z } from 'zod';

export const personParams = z.object({ id: z.uuid() });
export const paymentParams = z.object({ id: z.uuid() });
export const startBody = z.object({
  /** What the person saw as left to pay, in paise. Refused when it changed meanwhile. */
  amount: z.int().positive(),
});
export const startReply = z.object({ id: z.string(), url: z.string() });
export const statusReply = z.object({ status: z.enum(['open', 'paid', 'closed']) });

export type StartedPayment = z.infer<typeof startReply>;
export type PaymentStatus = z.infer<typeof statusReply>['status'];
