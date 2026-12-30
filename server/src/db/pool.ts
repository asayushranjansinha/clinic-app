// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import pg from 'pg';

const { builtins } = pg.types;
// Paise amounts and log numbers fit safely in a JavaScript number.
pg.types.setTypeParser(builtins.INT8, Number);
pg.types.setTypeParser(builtins.NUMERIC, Number);
// A calendar day must not become a Date, which would shift it across timezones.
pg.types.setTypeParser(builtins.DATE, (value) => value);

export type Pool = pg.Pool;
/** Anything that can run a query: the pool, or one transaction. */
export type Queryable = Pick<pg.PoolClient, 'query'>;

export function createPool(connectionString: string): Pool {
  const pool = new pg.Pool({
    connectionString,
    max: 10,
    // How alike a misspelled name must be to match. The default, 0.6, misses "Sonita" for "Sunita".
    options: '-c pg_trgm.word_similarity_threshold=0.4',
  });
  // Without a listener, a dropped idle connection would crash the process.
  pool.on('error', (error) => console.error('Idle database connection failed:', error.message));
  return pool;
}

export async function transaction<T>(pool: Pool, work: (tx: Queryable) => Promise<T>): Promise<T> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await work(client);
    await client.query('COMMIT');
    return result;
  } catch (error) {
    await client.query('ROLLBACK').catch(() => {});
    throw error;
  } finally {
    client.release();
  }
}

/** Transaction-long locks. Each number guards one kind of work. */
export const Lock = { write: 1, loginCodes: 2, migrate: 3 } as const;

export async function lock(tx: Queryable, key: (typeof Lock)[keyof typeof Lock]): Promise<void> {
  await tx.query('SELECT pg_advisory_xact_lock($1)', [key]);
}
