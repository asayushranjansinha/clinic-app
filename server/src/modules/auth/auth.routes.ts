// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { requirePermission } from '../../plugins/authentication.ts';
import { sessionSchema, signedInSchema } from '../sessions/sessions.schemas.ts';
import {
  codeBody,
  codeSentReply,
  codeUsageReply,
  loginBody,
  loginReply,
  okReply,
  refreshBody,
  verifyBody,
} from './auth.schemas.ts';
import { AuthService } from './auth.service.ts';
import { DemoLoginCodes } from './demo-login-codes.ts';
import { type CodeSender, LoginCodesService } from './login-codes.service.ts';

const DAY_MS = 24 * 60 * 60 * 1000;
const tags = ['Sign in'];

export const authRoutes: FastifyPluginAsyncZod<{ sendCode: CodeSender }> = async (app, { sendCode }) => {
  const { DEMO_LOGIN_CODE: demoCode, SERVER_SECRET: secret } = app.config;
  const codes = demoCode ? new DemoLoginCodes(demoCode) : new LoginCodesService(app.db, secret, sendCode);
  const auth = new AuthService(app.db, app.sessions, codes);

  const cleanup = setInterval(() => codes.deleteOld().catch((error) => app.log.error(error)), DAY_MS);
  cleanup.unref();
  app.addHook('onClose', async () => clearInterval(cleanup));

  app.post(
    '/auth/login',
    { config: { public: true }, schema: { tags, body: loginBody, response: { 200: loginReply } } },
    async (request) => auth.loginStaff(request.body, request.ip),
  );

  app.post(
    '/patient-auth/code',
    { config: { public: true }, schema: { tags, body: codeBody, response: { 200: codeSentReply } } },
    async (request) => codes.request(request.body.phone, 'patient', request.ip),
  );

  app.post(
    '/patient-auth/verify',
    { config: { public: true }, schema: { tags, body: verifyBody, response: { 200: signedInSchema } } },
    async (request) => auth.verifyPatient(request.body),
  );

  app.post(
    '/auth/refresh',
    { config: { public: true }, schema: { tags, body: refreshBody, response: { 200: signedInSchema } } },
    async (request) => app.sessions.refresh(request.body.refreshToken),
  );

  app.post(
    '/auth/logout',
    { config: { beforeTerms: true }, schema: { tags, response: { 200: okReply } } },
    async (request) => {
      await app.sessions.end(request.session.deviceId);
      return { ok: true as const };
    },
  );

  /** Lets the owner see it coming, before nobody new can sign in. */
  app.get(
    '/auth/code-usage',
    { preHandler: requirePermission('settings.manage'), schema: { tags, response: { 200: codeUsageReply } } },
    async () => codes.usage(),
  );

  app.get(
    '/auth/session',
    { config: { beforeTerms: true }, schema: { tags, response: { 200: sessionSchema } } },
    async (request) => request.session,
  );
};
