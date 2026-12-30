// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import type { Queryable } from '../../db/pool.ts';
import type { Service, ServiceDetails } from './services.schemas.ts';

const COLUMNS = `id, specialty, title, default_price AS price, default_sessions AS sessions, default_gap_days AS "gapDays",
  chart_kind AS "chartKind", active, version`;

/** Every service of the specialties the clinic offers now. */
export async function listServices(db: Queryable): Promise<Service[]> {
  const { rows } = await db.query<Service>(
    `SELECT ${COLUMNS} FROM services WHERE specialty = ANY ((SELECT specialties FROM clinic_settings)::text[])
     ORDER BY specialty, title`,
  );
  return rows;
}

export async function lockService(tx: Queryable, id: string): Promise<Service | null> {
  const { rows } = await tx.query<Service>(`SELECT ${COLUMNS} FROM services WHERE id = $1 FOR UPDATE`, [id]);
  return rows[0] ?? null;
}

export async function insertService(
  tx: Queryable,
  { id, specialty, details, createdBy }: { id: string; specialty: string; details: ServiceDetails; createdBy: string },
): Promise<Service> {
  const { rows } = await tx.query<Service>(
    `INSERT INTO services (id, specialty, title, default_price, default_sessions, default_gap_days, chart_kind, created_by)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8) RETURNING ${COLUMNS}`,
    [id, specialty, ...valuesOf(details), createdBy],
  );
  return rows[0]!;
}

export async function updateService(
  tx: Queryable,
  id: string,
  { details, active }: { details: ServiceDetails; active: boolean },
): Promise<Service> {
  const { rows } = await tx.query<Service>(
    `UPDATE services SET title = $2, default_price = $3, default_sessions = $4, default_gap_days = $5, chart_kind = $6,
            active = $7, version = version + 1, updated_at = now()
     WHERE id = $1 RETURNING ${COLUMNS}`,
    [id, ...valuesOf(details), active],
  );
  return rows[0]!;
}

function valuesOf({ title, price, sessions, gapDays, chartKind }: ServiceDetails): unknown[] {
  return [title, price, sessions, gapDays, chartKind];
}
