// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import type { FastifyPluginAsync } from 'fastify';

const PAGE = `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Back to the app</title>
<meta name="viewport" content="width=device-width, initial-scale=1"><style>
body{margin:0;min-height:90vh;display:grid;place-content:center;gap:8px;padding:24px;text-align:center;background:#E2E2DA;color:#1E1E1C;font:17px/1.5 system-ui}
h1{margin:0;font-size:24px;font-weight:500}p{margin:0;color:#5C5C56}
</style></head>
<body><h1>Taking you back to the app</h1><p>If this page stays, you can close it.</p></body></html>`;

/** The page has its own styles, which the policy for the rest of the server does not allow. */
const POLICY = "default-src 'none'; style-src 'unsafe-inline'; frame-ancestors 'none'";

/** Where a provider's page ends. The app closes it as soon as the payment is decided. */
export const paymentReturn: FastifyPluginAsync = async (app) => {
  app.get('/payments/return', { config: { public: true } }, async (_request, reply) =>
    reply.type('text/html').header('content-security-policy', POLICY).send(PAGE),
  );
};
