// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import { randomBytes } from 'node:crypto';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { type Roles, uuidv7 } from '@clinic/shared';
import type { FastifyInstance } from 'fastify';
import { buildApp } from '../src/app.ts';
import { hashPassword } from '../src/common/passwords.ts';
import type { Tokens } from '../src/modules/sessions/sessions.schemas.ts';
import { loadConfig } from '../src/config.ts';
import { createPool, type Pool } from '../src/db/pool.ts';
import { migrate } from '../src/db/migrate.ts';
import type { PaymentGateway } from '../src/payment-gateways/gateway.ts';
import { installSetup, SETUPS } from '../src/setups/index.ts';

export const PASSWORD = 'correct horse battery';
const passwordHash = await hashPassword(PASSWORD);

export interface Reply {
  status: number;
  body: any;
}

export interface TestClinic {
  app: FastifyInstance;
  pool: Pool;
  /** Where this clinic keeps uploaded files. */
  filesDir: string;
  /** Codes "sent" so far, newest last. */
  sent: { phone: string; code: string }[];
  addUser(phone: string, roles?: Partial<Roles>): Promise<string>;
  call(method: 'GET' | 'POST', url: string, options?: { token?: string; body?: unknown; ip?: string }): Promise<Reply>;
  /** Sends a file with its details, as a phone does. */
  upload(url: string, fields: Record<string, string>, bytes: Buffer, token: string | null): Promise<Reply>;
  /** Signs staff in and accepts the current terms, as the app does. */
  signIn(phone: string): Promise<Tokens>;
  /** Signs a patient in with a code and accepts the current terms. */
  signInPatient(phone: string): Promise<Tokens>;
  acceptTerms(token: string): Promise<Reply>;
  /** Takes the clinic and everyone in it away, as before it was opened. */
  emptyDatabase(): Promise<void>;
  close(): Promise<void>;
}

/** A complete server on its own throwaway PostgreSQL database. */
export async function createClinic(settings: NodeJS.ProcessEnv = {}, gateway: PaymentGateway | null = null): Promise<TestClinic> {
  const { DATABASE_OWNER_URL, DATABASE_URL, DB_APP_PASSWORD } = process.env;
  if (!DATABASE_OWNER_URL || !DATABASE_URL || !DB_APP_PASSWORD) throw new Error('Run "npm run setup -w server" first.');
  const name = `clinic_test_${randomBytes(6).toString('hex')}`;
  const forDatabase = (url: string) => Object.assign(new URL(url), { pathname: `/${name}` }).toString();

  const admin = createPool(DATABASE_OWNER_URL);
  await admin.query(`CREATE DATABASE ${name}`);
  // Roles belong to the whole server, so test files running side by side take turns here.
  const turn = await admin.connect();
  await turn.query('SELECT pg_advisory_lock(99)');
  try {
    await migrate(forDatabase(DATABASE_OWNER_URL), DB_APP_PASSWORD);
  } finally {
    await turn.query('SELECT pg_advisory_unlock(99)');
    turn.release();
  }

  const pool = createPool(forDatabase(DATABASE_URL));
  await pool.query(
    "INSERT INTO clinic_settings (name, phone, specialties, is_demo) VALUES ('Test Clinic', '+919800000000', '{general,dental,physiotherapy}', $1)",
    [settings.NODE_ENV === 'demo'],
  );
  for (const setup of Object.values(SETUPS)) await installSetup(pool, setup);
  const sent: TestClinic['sent'] = [];
  const filesDir = await mkdtemp(join(tmpdir(), 'clinic-test-'));
  const app = await buildApp({
    config: loadConfig({ NODE_ENV: 'test', DATABASE_URL, SERVER_SECRET: 'x'.repeat(32), FILES_DIR: filesDir, ...settings }),
    pool,
    gateway,
    sendCode: async (phone, code) => void sent.push({ phone, code }),
  });

  const call: TestClinic['call'] = async (method, url, { token, body, ip } = {}) => {
    const response = await app.inject({
      method,
      url,
      ...(ip && { remoteAddress: ip }),
      ...(body !== undefined && { payload: body as object }),
      headers: token ? { authorization: `Bearer ${token}` } : {},
    });
    return { status: response.statusCode, body: response.json() };
  };

  const acceptTerms: TestClinic['acceptTerms'] = async (token) => {
    const { documents } = (await call('GET', '/v1/legal')).body;
    const documentIds = documents.map((document: { id: string }) => document.id);
    return call('POST', '/v1/legal/accept', { token, body: { documentIds } });
  };

  return {
    app,
    pool,
    filesDir,
    sent,
    call,
    acceptTerms,
    async upload(url, fields, bytes, token) {
      const form = new FormData();
      // Phones may send the file before its details, so the order must not matter.
      form.append('file', new Blob([new Uint8Array(bytes)]), 'whatever.exe');
      for (const [name, value] of Object.entries(fields)) form.append(name, value);
      const encoded = new Response(form);
      const response = await app.inject({
        method: 'POST',
        url,
        headers: {
          'content-type': encoded.headers.get('content-type')!,
          ...(token && { authorization: `Bearer ${token}` }),
        },
        payload: Buffer.from(await encoded.arrayBuffer()),
      });
      return { status: response.statusCode, body: response.json() };
    },
    async emptyDatabase() {
      const owner = createPool(forDatabase(DATABASE_OWNER_URL));
      await owner.query('TRUNCATE clinic_settings, users, services, form_templates CASCADE');
      await owner.end();
    },
    async addUser(phone, roles = {}) {
      const id = uuidv7();
      const staff = roles.isOwner || roles.isDoctor || roles.isReception;
      await pool.query(
        `INSERT INTO users (id, name, phone, password_hash, is_owner, is_doctor, is_reception, specialty, registration_no)
         VALUES ($1, 'Test person', $2, $3, $4, $5, $6, 'general', 'T-1')`,
        [
          id,
          phone,
          staff ? passwordHash : null,
          roles.isOwner ?? false,
          roles.isDoctor ?? false,
          roles.isReception ?? false,
        ],
      );
      return id;
    },
    async signIn(phone) {
      const body = { phone, password: PASSWORD, deviceName: 'Test phone' };
      let reply = await call('POST', '/v1/auth/login', { body });
      if (reply.body.step === 'code') {
        reply = await call('POST', '/v1/auth/login', { body: { ...body, code: sent.at(-1)!.code } });
      }
      if (reply.status !== 200) throw new Error(`Sign in failed: ${JSON.stringify(reply.body)}`);
      await acceptTerms(reply.body.tokens.accessToken);
      return reply.body.tokens;
    },
    async signInPatient(phone) {
      // Each patient on their own network, as one address may only ask for so many codes.
      const ip = `10.0.${phone.slice(-4, -2)}.${phone.slice(-2)}`.replace(/\.0(\d)/g, '.$1');
      await call('POST', '/v1/patient-auth/code', { body: { phone }, ip });
      const { code } = sent.findLast((one) => one.phone === phone)!;
      const reply = await call('POST', '/v1/patient-auth/verify', { body: { phone, code, deviceName: 'Test phone' }, ip });
      if (reply.status !== 200) throw new Error(`Sign in failed: ${JSON.stringify(reply.body)}`);
      await acceptTerms(reply.body.tokens.accessToken);
      return reply.body.tokens;
    },
    async close() {
      await app.close();
      await pool.end();
      await rm(filesDir, { recursive: true });
      await admin.query(`DROP DATABASE ${name} WITH (FORCE)`);
      await admin.end();
    },
  };
}
