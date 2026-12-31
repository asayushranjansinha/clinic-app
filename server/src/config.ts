// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import { z } from 'zod';

const schema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'demo', 'production']).default('development'),
  /** Signs anyone in on a demo server, where every person is made up. Refused everywhere else. */
  DEMO_LOGIN_CODE: z.string().regex(/^\d{6}$/, 'Use 6 digits.').optional(),
  HOST: z.string().default('127.0.0.1'),
  PORT: z.coerce.number().int().default(4100),
  DATABASE_URL: z.url(),
  /** Signs access tokens and login code hashes. */
  SERVER_SECRET: z.string().min(32),
  /** Where uploaded files are kept. Back it up together with the database. */
  FILES_DIR: z.string().min(1).default('storage'),
  /** Set when a reverse proxy in front of the server supplies the client address. */
  TRUST_PROXY: z.stringbool().default(false),
  /** The server's address on the internet, such as https://app.clinic.in. Payment pages lead back to it. */
  PUBLIC_URL: z.url({ protocol: /^https?$/ }).transform((url) => url.replace(/\/+$/, '')).optional(),
  /** Meta's key and number for sending. Until both are set, messages only appear in the server log. */
  WHATSAPP_TOKEN: z.string().min(1).optional(),
  WHATSAPP_PHONE_NUMBER_ID: z.string().regex(/^\d+$/).optional(),
  /** Set once WhatsApp has approved the login code template. */
  WHATSAPP_LOGIN_CODES: z.stringbool().default(false),
  /** Both are needed to receive delivery reports. */
  WHATSAPP_APP_SECRET: z.string().min(1).optional(),
  WHATSAPP_VERIFY_TOKEN: z.string().min(16).optional(),
  /** Only needed once the Expo account asks for a key. In development, it sends to real phones instead of the simulator. */
  EXPO_ACCESS_TOKEN: z.string().min(1).optional(),
  /** The clinic's own account with one payment provider. Without any, patients cannot pay inside the app. */
  RAZORPAY_KEY_ID: z.string().regex(/^rzp_(test|live)_/).optional(),
  RAZORPAY_KEY_SECRET: z.string().min(1).optional(),
  /** Lets Razorpay tell the server about payments at once. Without it, the server asks. */
  RAZORPAY_WEBHOOK_SECRET: z.string().min(16).optional(),
  PHONEPE_CLIENT_ID: z.string().min(1).optional(),
  PHONEPE_CLIENT_SECRET: z.string().min(1).optional(),
  PHONEPE_CLIENT_VERSION: z.string().regex(/^\d+$/).default('1'),
  /** Off means PhonePe's sandbox, which takes test money only. */
  PHONEPE_LIVE: z.stringbool().default(false),
})
  .refine((config) => !(config.RAZORPAY_KEY_ID && config.PHONEPE_CLIENT_ID), {
    error: 'Set up either Razorpay or PhonePe, not both.',
  })
  .refine((config) => !config.PHONEPE_LIVE || config.PUBLIC_URL, {
    error: 'Real PhonePe payments need PUBLIC_URL.',
  })
  .refine((config) => (config.NODE_ENV === 'demo') === (config.DEMO_LOGIN_CODE !== undefined), {
    error: 'DEMO_LOGIN_CODE and NODE_ENV=demo only work together. A real clinic must have neither.',
  })
  .refine((config) => config.NODE_ENV !== 'demo' || !reachesRealPeople(config), {
    error: 'A demo cannot send WhatsApp messages or take real payments.',
  });

function reachesRealPeople(config: { WHATSAPP_TOKEN?: string; PHONEPE_LIVE: boolean; RAZORPAY_KEY_ID?: string }): boolean {
  return Boolean(config.WHATSAPP_TOKEN || config.PHONEPE_LIVE || config.RAZORPAY_KEY_ID?.startsWith('rzp_live_'));
}

export type Config = z.infer<typeof schema>;

export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  const parsed = schema.safeParse(env);
  if (!parsed.success) {
    throw new Error(`Invalid server configuration:\n${z.prettifyError(parsed.error)}`);
  }
  return parsed.data;
}
