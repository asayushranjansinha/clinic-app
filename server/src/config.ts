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
  /** Meta's key and number for sending. Until both are set, messages only appear in the server log. */
  WHATSAPP_TOKEN: z.string().min(1).optional(),
  WHATSAPP_PHONE_NUMBER_ID: z.string().regex(/^\d+$/).optional(),
  /** Set once WhatsApp has approved the login code template. */
  WHATSAPP_LOGIN_CODES: z.stringbool().default(false),
  /** Both are needed to receive delivery reports. */
  WHATSAPP_APP_SECRET: z.string().min(1).optional(),
  WHATSAPP_VERIFY_TOKEN: z.string().min(16).optional(),
});

export type Config = z.infer<typeof schema>;

export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  const parsed = schema.safeParse(env);
  if (!parsed.success) {
    throw new Error(`Invalid server configuration:\n${z.prettifyError(parsed.error)}`);
  }
  return parsed.data;
}
