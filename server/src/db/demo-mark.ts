// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import type { Pool } from './pool.ts';

/**
 * Stops the server unless it and its database agree on being a demo. Without this, one wrong
 * setting could open a real clinic's records to anyone who knows the invite code.
 */
export async function checkDemoMark(db: Pool, demo: boolean): Promise<void> {
  const { rows } = await db.query<{ isDemo: boolean }>('SELECT is_demo AS "isDemo" FROM clinic_settings');
  const marked = rows[0]?.isDemo ?? false;
  if (demo && !marked) throw new Error('A demo server needs a database created as a demo. This one is not.');
  if (!demo && marked) throw new Error('This database belongs to a demo. Start the server with NODE_ENV=demo.');
}
