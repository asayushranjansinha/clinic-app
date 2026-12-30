// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

/** Whether a query failed because it broke the named database rule. */
export function violates(error: unknown, constraint: string): boolean {
  return error instanceof Error && 'constraint' in error && error.constraint === constraint;
}
