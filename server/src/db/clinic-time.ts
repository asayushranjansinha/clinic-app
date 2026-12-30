// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import type { Queryable } from './pool.ts';

/** The clinic's timezone, for use inside a query. Every calendar day and wall-clock time is meant in it. */
export const ZONE = '(SELECT timezone FROM clinic_settings)';

export interface ClinicNow {
  /** "YYYY-MM-DD" */
  today: string;
  /** "HH:MM" */
  time: string;
}

/** The date and time on the clinic's wall, whatever the server's timezone. Now, or at the moment given. */
export async function clinicNow(db: Queryable, at: Date | null = null): Promise<ClinicNow> {
  const { rows } = await db.query<ClinicNow>(
    `SELECT to_char(moment, 'YYYY-MM-DD') AS today, to_char(moment, 'HH24:MI') AS time
     FROM (SELECT coalesce($1, now()) AT TIME ZONE ${ZONE} AS moment) clock`,
    [at],
  );
  return rows[0]!;
}
