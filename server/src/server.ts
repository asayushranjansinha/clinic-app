// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import { buildApp } from './app.ts';
import { loadConfig } from './config.ts';
import { createPool } from './db/pool.ts';

const config = loadConfig();
if (config.NODE_ENV === 'production') {
  // Refuse to start rather than print login codes to a production log.
  throw new Error('No message provider is configured for sending login codes.');
}

const pool = createPool(config.DATABASE_URL);
const app = await buildApp({
  config,
  pool,
  sendCode: async (phone, code) => console.log(`[development] Login code for ${phone}: ${code}`),
});

/** Requests under way get this long to finish. Phones keep idle connections open for much longer. */
const GRACE_MS = 5_000;

for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.once(signal, async () => {
    setTimeout(() => app.server.closeAllConnections(), GRACE_MS).unref();
    await app.close();
    await pool.end();
  });
}

await app.listen({ host: config.HOST, port: config.PORT });
