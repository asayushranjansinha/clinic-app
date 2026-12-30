// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import type { ChartKind, FormField } from '@clinic/shared';
import type { Queryable } from '../../db/pool.ts';
import type { Setup } from './clinical.schemas.ts';

export interface VisitForm {
  id: string;
  fields: FormField[];
}

/** The questions a doctor of this specialty answers now. */
export async function findVisitForm(db: Queryable, specialty: string | null): Promise<VisitForm | null> {
  const { rows } = await db.query<VisitForm>(
    "SELECT id, fields FROM form_templates WHERE specialty = $1 AND kind = 'visit' AND active ORDER BY version DESC LIMIT 1",
    [specialty],
  );
  return rows[0] ?? null;
}

export async function listServices(db: Queryable, specialty: string | null): Promise<Setup['services']> {
  const { rows } = await db.query<Setup['services'][number]>(
    `SELECT id, title, default_price AS price, default_sessions AS sessions, default_gap_days AS "gapDays",
            chart_kind AS "chartKind"
     FROM services WHERE specialty = $1 AND active ORDER BY title`,
    [specialty],
  );
  return rows;
}

export async function findService(
  db: Queryable,
  id: string,
): Promise<{ title: string; chartKind: ChartKind } | null> {
  const { rows } = await db.query<{ title: string; chartKind: ChartKind }>(
    'SELECT title, chart_kind AS "chartKind" FROM services WHERE id = $1 AND active',
    [id],
  );
  return rows[0] ?? null;
}
