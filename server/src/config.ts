// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import { z } from 'zod';

const schema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  HOST: z.string().default('127.0.0.1'),
  PORT: z.coerce.number().int().default(4100),
  DATABASE_URL: z.url(),
  /** Signs access tokens and login code hashes. */
  SERVER_SECRET: z.string().min(32),
  /** Where uploaded files are kept. Back it up together with the database. */
  FILES_DIR: z.string().min(1).default('storage'),
  /** Set when a reverse proxy in front of the server supplies the client address. */
  TRUST_PROXY: z.stringbool().default(false),
});

export type Config = z.infer<typeof schema>;

export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  const parsed = schema.safeParse(env);
  if (!parsed.success) {
    throw new Error(`Invalid server configuration:\n${z.prettifyError(parsed.error)}`);
  }
  return parsed.data;
}
