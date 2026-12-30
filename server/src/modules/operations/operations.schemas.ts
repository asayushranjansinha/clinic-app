// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import { z } from 'zod';

/** `input` is checked against the operation's own schema once its type is known. */
export const operationBody = z.object({
  id: z.uuid(),
  type: z.string().max(60),
  input: z.unknown(),
  /** How long a change waited on the phone for internet. A duration, because a phone's clock can be wrong. */
  waitedSeconds: z.int().min(0).default(0),
});
export const operationReply = z.object({ result: z.unknown() });

export type OperationRequest = z.output<typeof operationBody>;
