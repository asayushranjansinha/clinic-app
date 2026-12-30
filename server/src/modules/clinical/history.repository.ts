// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import type { Answers } from '@clinic/shared';
import { ZONE } from '../../db/clinic-time.ts';
import type { Queryable } from '../../db/pool.ts';
import type { History } from './history.schemas.ts';

/** With the questions as they were answered, or today's questions for someone who has not answered any. */
export async function findHistory(db: Queryable, patientId: string): Promise<History | null> {
  const { rows } = await db.query<History>(
    `SELECT p.version, f.fields, p.history_answers AS answers, p.allergies,
            CASE WHEN p.history_answers IS NOT NULL THEN json_build_object(
              'on', (p.history_saved_at AT TIME ZONE ${ZONE})::date, 'id', u.id, 'name', u.name) END AS saved
     FROM patients p LEFT JOIN users u ON u.id = p.history_saved_by
     JOIN form_templates f ON f.id = coalesce(p.history_template_id, (
       SELECT id FROM form_templates WHERE specialty = 'common' AND kind = 'history' AND active ORDER BY version DESC LIMIT 1))
     WHERE p.id = $1`,
    [patientId],
  );
  return rows[0] ?? null;
}

/** Allergies are only added here. Taking one off the list is for staff, in the patient's details. */
export async function writeHistory(
  tx: Queryable,
  { patientId, answers, newAllergies, by, at }: { patientId: string; answers: Answers; newAllergies: string[]; by: string; at: Date },
): Promise<void> {
  await tx.query(
    `UPDATE patients SET history_answers = $2, history_saved_by = $3, history_saved_at = $4, allergies = allergies || $5::text[],
            history_template_id = coalesce(history_template_id, (
              SELECT id FROM form_templates WHERE specialty = 'common' AND kind = 'history' AND active
              ORDER BY version DESC LIMIT 1)),
            version = version + 1, updated_at = now()
     WHERE id = $1`,
    [patientId, JSON.stringify(answers), by, at, newAllergies],
  );
}

