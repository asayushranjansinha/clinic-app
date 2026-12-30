// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import type { Permission } from '@clinic/shared';
import type { z } from 'zod';
import { type AuditEntry } from '../audit.ts';
import type { Session } from '../auth/sessions.ts';
import type { Queryable } from '../db.ts';

export interface OperationContext {
  tx: Queryable;
  session: Session;
  audit(entry: AuditEntry): Promise<void>;
}

/** One thing a person can change. Its input is checked before `run` sees it. */
export interface Operation<Schema extends z.ZodType = z.ZodType> {
  permission: Permission;
  input: Schema;
  run(ctx: OperationContext, input: z.output<Schema>): Promise<unknown>;
}

/** Infers the input type of `run` from the schema. */
export function operation<Schema extends z.ZodType>(definition: Operation<Schema>): Operation<Schema> {
  return definition;
}
