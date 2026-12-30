// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import { readdir, readFile } from 'node:fs/promises';
import pg from 'pg';
import { createPool, lock, Lock, transaction } from './pool.ts';

const MIGRATIONS = new URL('../../migrations/', import.meta.url);

/**
 * Applies pending migrations in file order, all or nothing. Runs as the database
 * owner; the server itself connects as clinic_app, which cannot alter tables.
 */
export async function migrate(ownerUrl: string, appPassword: string): Promise<string[]> {
  const pool = createPool(ownerUrl);
  try {
    return await transaction(pool, async (tx) => {
      await lock(tx, Lock.migrate);
      const role = await tx.query("SELECT 1 FROM pg_roles WHERE rolname = 'clinic_app'");
      const verb = role.rowCount ? 'ALTER' : 'CREATE';
      await tx.query(`${verb} ROLE clinic_app LOGIN PASSWORD ${pg.escapeLiteral(appPassword)}`);

      await tx.query(
        'CREATE TABLE IF NOT EXISTS schema_migrations (name text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now())',
      );
      const done = await tx.query<{ name: string }>('SELECT name FROM schema_migrations');
      const applied = new Set(done.rows.map((row) => row.name));
      const files = (await readdir(MIGRATIONS)).filter((name) => name.endsWith('.sql')).sort();
      const pending = files.filter((name) => !applied.has(name));
      for (const name of pending) {
        await tx.query(await readFile(new URL(name, MIGRATIONS), 'utf8'));
        await tx.query('INSERT INTO schema_migrations (name) VALUES ($1)', [name]);
      }
      return pending;
    });
  } finally {
    await pool.end();
  }
}
