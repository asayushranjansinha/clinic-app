// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

// Starts the server on a host that offers no separate step before a release, such as Render's
// free plan: updates the database, opens the clinic if there is none yet, then serves.
import { hostedUrls } from '../src/db/hosted-urls.ts';
import { migrate } from '../src/db/migrate.ts';
import { createPool } from '../src/db/pool.ts';
import { openClinic } from '../src/setups/open-clinic.ts';

const { DATABASE_OWNER_URL, DB_APP_PASSWORD, NODE_ENV } = process.env;
if (!DATABASE_OWNER_URL || !DB_APP_PASSWORD) throw new Error('DATABASE_OWNER_URL and DB_APP_PASSWORD must be set.');

const { ownerUrl, appUrl } = hostedUrls(DATABASE_OWNER_URL, DB_APP_PASSWORD);
const applied = await migrate(ownerUrl, DB_APP_PASSWORD);
console.log(applied.length ? `Applied: ${applied.join(', ')}` : 'Database is up to date');

const pool = createPool(appUrl);
const outcome = await openClinic(pool, process.env, NODE_ENV === 'demo');
await pool.end();
console.log(outcome === 'opened' ? 'Opened a new clinic' : 'The clinic is already open');

// The server only ever gets the restricted login, and has no use for the owner's password.
process.env.DATABASE_URL = appUrl;
for (const secret of ['DATABASE_OWNER_URL', 'DB_APP_PASSWORD', 'OWNER_PASSWORD']) delete process.env[secret];
await import('../src/server.ts');
