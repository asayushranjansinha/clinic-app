// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import type { Permission } from '@clinic/shared';
import type { z } from 'zod';
import type { Queryable } from '../../db/pool.ts';
import type { NewAuditEntry } from '../audit/audit.repository.ts';
import type { Session } from '../sessions/sessions.schemas.ts';

export interface OperationContext {
  tx: Queryable;
  session: Session;
  /** When the person made the change. Earlier than now for one that waited for internet. */
  at: Date;
  audit(entry: NewAuditEntry): Promise<void>;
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
