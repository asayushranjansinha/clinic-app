// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import helmet from '@fastify/helmet';
import rateLimit from '@fastify/rate-limit';
import fp from 'fastify-plugin';

/** Safe response headers and a general request limit. Login codes have stricter limits of their own. */
export const security = fp(
  async (app) => {
    await app.register(helmet, {
      // The API returns only JSON, so a browser may load nothing from it. The development
      // API page needs its own scripts and styles.
      contentSecurityPolicy:
        app.config.NODE_ENV === 'development'
          ? false
          : { useDefaults: false, directives: { defaultSrc: ["'none'"], frameAncestors: ["'none'"] } },
    });
    // Every phone in the clinic shares one Wi-Fi address, so this has to fit all of them together.
    await app.register(rateLimit, { max: 1500, timeWindow: '1 minute' });
  },
  { name: 'security' },
);
