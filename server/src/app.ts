// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import Fastify, { type FastifyInstance } from 'fastify';
import { serializerCompiler, validatorCompiler } from 'fastify-type-provider-zod';
import { FileStorage } from './common/file-storage.ts';
import type { Config } from './config.ts';
import { checkDemoMark } from './db/demo-mark.ts';
import type { Pool } from './db/pool.ts';
import { accessRoutes } from './modules/access/access.routes.ts';
import { appointmentsRoutes } from './modules/appointments/appointments.routes.ts';
import { clinicalRoutes } from './modules/clinical/clinical.routes.ts';
import { auditRoutes } from './modules/audit/audit.routes.ts';
import { authRoutes } from './modules/auth/auth.routes.ts';
import type { CodeSender } from './modules/auth/login-codes.service.ts';
import { billingRoutes } from './modules/billing/billing.routes.ts';
import { clinicRoutes } from './modules/clinic/clinic.routes.ts';
import { filesRoutes } from './modules/files/files.routes.ts';
import { legalRoutes } from './modules/legal/legal.routes.ts';
import { meRoutes } from './modules/me/me.routes.ts';
import { recordsRoutes } from './modules/me/records.routes.ts';
import { whatsAppWebhook } from './modules/messages/webhook.routes.ts';
import { notificationsRoutes } from './modules/notifications/notifications.routes.ts';
import { onlinePaymentsRoutes } from './modules/online-payments/online-payments.routes.ts';
import { paymentReturn } from './modules/online-payments/return.routes.ts';
import { razorpayWebhook } from './modules/online-payments/webhook.routes.ts';
import { operationsRoutes } from './modules/operations/operations.routes.ts';
import { patientsRoutes } from './modules/patients/patients.routes.ts';
import { recoveryRoutes } from './modules/recovery/recovery.routes.ts';
import { scheduleRoutes } from './modules/schedule/schedule.routes.ts';
import { servicesRoutes } from './modules/services/services.routes.ts';
import { staffRoutes } from './modules/staff/staff.routes.ts';
import { apiDocs } from './plugins/api-docs.ts';
import { authentication } from './plugins/authentication.ts';
import { errorHandling } from './plugins/error-handling.ts';
import { security } from './plugins/security.ts';
import type { PaymentGateway } from './payment-gateways/gateway.ts';

declare module 'fastify' {
  interface FastifyInstance {
    config: Config;
    db: Pool;
    storage: FileStorage;
    /** Null when patients cannot pay inside the app. */
    gateway: PaymentGateway | null;
  }
}

export interface AppDeps {
  config: Config;
  pool: Pool;
  sendCode: CodeSender;
  gateway?: PaymentGateway | null;
}

/** Builds the server without opening a port, so tests can call it directly. */
export async function buildApp({ config, pool, sendCode, gateway = null }: AppDeps): Promise<FastifyInstance> {
  await checkDemoMark(pool, config.NODE_ENV === 'demo');
  const app = Fastify({
    trustProxy: config.TRUST_PROXY,
    bodyLimit: 256 * 1024,
    // Logs carry the route pattern, never the URL, body or headers, which may hold patient details.
    logger:
      config.NODE_ENV === 'test'
        ? false
        : { serializers: { req: (req) => ({ method: req.method, route: req.routeOptions?.url }) } },
  });
  app.setValidatorCompiler(validatorCompiler);
  app.setSerializerCompiler(serializerCompiler);
  app.decorate('config', config);
  app.decorate('db', pool);
  app.decorate('storage', new FileStorage(config.FILES_DIR));
  app.decorate('gateway', gateway);

  await app.register(errorHandling);
  await app.register(security);
  if (config.NODE_ENV === 'development') await app.register(apiDocs);

  app.get('/health', async () => {
    await pool.query('SELECT 1');
    return { ok: true };
  });

  // Everything in this scope needs a signed-in person, unless its route says otherwise.
  await app.register(
    async (v1) => {
      await v1.register(authentication);
      await v1.register(authRoutes, { sendCode });
      await v1.register(clinicRoutes);
      await v1.register(servicesRoutes);
      await v1.register(legalRoutes);
      await v1.register(operationsRoutes);
      await v1.register(patientsRoutes);
      await v1.register(accessRoutes);
      await v1.register(scheduleRoutes);
      await v1.register(appointmentsRoutes);
      await v1.register(clinicalRoutes);
      await v1.register(billingRoutes);
      await v1.register(recoveryRoutes);
      await v1.register(filesRoutes);
      await v1.register(staffRoutes);
      await v1.register(auditRoutes);
      await v1.register(notificationsRoutes);
      await v1.register(meRoutes);
      await v1.register(recordsRoutes);
      await v1.register(onlinePaymentsRoutes);
      await v1.register(paymentReturn);
      const { WHATSAPP_APP_SECRET: appSecret, WHATSAPP_VERIFY_TOKEN: verifyToken } = config;
      if (appSecret && verifyToken) await v1.register(whatsAppWebhook, { appSecret, verifyToken });
      const { RAZORPAY_WEBHOOK_SECRET: secret } = config;
      if (gateway && secret) await v1.register(razorpayWebhook, { secret, gateway });
    },
    { prefix: '/v1' },
  );
  return app;
}
