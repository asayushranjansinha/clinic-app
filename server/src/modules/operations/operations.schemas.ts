// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import { z } from 'zod';

/** `input` is checked against the operation's own schema once its type is known. */
export const operationBody = z.object({ id: z.uuid(), type: z.string().max(60), input: z.unknown() });
export const operationReply = z.object({ result: z.unknown() });

export type OperationRequest = z.output<typeof operationBody>;
