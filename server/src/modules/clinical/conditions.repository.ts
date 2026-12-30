// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import type { Queryable } from '../../db/pool.ts';
import type { Condition } from './clinical.schemas.ts';

const COLUMNS = 'id, chart_kind AS "chartKind", site, condition, note';

export async function listConditions(db: Queryable, patientId: string): Promise<Condition[]> {
  const { rows } = await db.query<Condition>(
    `SELECT ${COLUMNS} FROM chart_conditions WHERE patient_id = $1 AND removed_at IS NULL ORDER BY recorded_at DESC`,
    [patientId],
  );
  return rows;
}

export async function insertCondition(
  tx: Queryable,
  { patientId, recordedBy, ...condition }: Condition & { patientId: string; recordedBy: string },
): Promise<void> {
  await tx.query(
    `INSERT INTO chart_conditions (id, patient_id, chart_kind, site, condition, note, recorded_at, recorded_by)
     VALUES ($1, $2, $3, $4, $5, $6, now(), $7)`,
    [
      condition.id,
      patientId,
      condition.chartKind,
      condition.site,
      condition.condition,
      condition.note,
      recordedBy,
    ],
  );
}

/** Keeps the row, so the history of the chart is never lost. */
export async function removeCondition(
  tx: Queryable,
  id: string,
): Promise<{ patientId: string; site: string; condition: string } | null> {
  const { rows } = await tx.query<{ patientId: string; site: string; condition: string }>(
    `UPDATE chart_conditions SET removed_at = now() WHERE id = $1 AND removed_at IS NULL
     RETURNING patient_id AS "patientId", site, condition`,
    [id],
  );
  return rows[0] ?? null;
}
