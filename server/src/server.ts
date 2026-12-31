// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import { buildApp } from './app.ts';
import { loadConfig } from './config.ts';
import { createPool } from './db/pool.ts';
import { startDelivery } from './modules/messages/delivery.ts';
import { cloudApiSender } from './whatsapp/cloud-api.ts';
import { whatsAppCodeSender } from './whatsapp/login-code.ts';
import { logSender } from './whatsapp/sender.ts';

const config = loadConfig();
const { WHATSAPP_TOKEN: token, WHATSAPP_PHONE_NUMBER_ID: phoneNumberId, WHATSAPP_LOGIN_CODES: sendsCodes } = config;
const whatsApp = token && phoneNumberId ? cloudApiSender({ token, phoneNumberId }) : null;
if (config.NODE_ENV === 'production' && !(whatsApp && sendsCodes)) {
  // Refuse to start rather than print login codes and patients' names to a production log.
  throw new Error('WhatsApp must be set up for messages and login codes.');
}

const pool = createPool(config.DATABASE_URL);
const app = await buildApp({
  config,
  pool,
  sendCode:
    whatsApp && sendsCodes
      ? whatsAppCodeSender(whatsApp)
      : async (phone, code) => console.log(`[development] Login code for ${phone}: ${code}`),
});

const stopDelivery = startDelivery(pool, whatsApp ?? logSender, app.log);

/** Requests under way get this long to finish. Phones keep idle connections open for much longer. */
const GRACE_MS = 5_000;

for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.once(signal, async () => {
    setTimeout(() => app.server.closeAllConnections(), GRACE_MS).unref();
    await Promise.all([app.close(), stopDelivery()]);
    await pool.end();
  });
}

await app.listen({ host: config.HOST, port: config.PORT });
