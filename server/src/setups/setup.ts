// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import { type ChartKind, type FormField, uuidv7 } from '@clinic/shared';
import type { Queryable } from '../db/pool.ts';

export interface SetupService {
  title: string;
  /** In paise. The owner sets the clinic's own prices. */
  price: number;
  sessions?: number;
  gapDays?: number;
  chart?: ChartKind;
}

/** What makes one specialty different from another. Data for the database, not code. */
export interface SpecialtySetup {
  specialty: string;
  visitForm: FormField[];
  services: SetupService[];
}

/**
 * Loads a specialty into a clinic. Safe to run again: prices and services the clinic
 * changed stay as they are, and a changed form becomes a new version beside the old one.
 */
export async function installSetup(tx: Queryable, { specialty, visitForm, services }: SpecialtySetup): Promise<void> {
  for (const { title, price, sessions = 1, gapDays = null, chart = 'none' } of services) {
    await tx.query(
      `INSERT INTO services (id, specialty, title, default_price, default_sessions, default_gap_days, chart_kind)
       VALUES ($1, $2, $3, $4, $5, $6, $7) ON CONFLICT (specialty, title) DO NOTHING`,
      [uuidv7(), specialty, title, price, sessions, gapDays, chart],
    );
  }
  const fields = JSON.stringify(visitForm);
  const { rows } = await tx.query<{ version: number; same: boolean }>(
    `SELECT version, fields = $2::jsonb AS same FROM form_templates
     WHERE specialty = $1 AND kind = 'visit' ORDER BY version DESC LIMIT 1`,
    [specialty, fields],
  );
  const latest = rows[0];
  if (latest?.same) return;
  await tx.query("UPDATE form_templates SET active = false WHERE specialty = $1 AND kind = 'visit'", [specialty]);
  await tx.query("INSERT INTO form_templates (id, specialty, kind, version, fields) VALUES ($1, $2, 'visit', $3, $4)", [
    uuidv7(),
    specialty,
    (latest?.version ?? 0) + 1,
    fields,
  ]);
}
