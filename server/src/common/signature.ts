// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import { createHmac, timingSafeEqual } from 'node:crypto';
import type { FastifyInstance } from 'fastify';

const MAX_BYTES = 3 * 1024 * 1024;

/** Keeps the body as bytes, because a signature covers those exactly. For the routes of this scope only. */
export function acceptRawJson(app: FastifyInstance): void {
  app.removeContentTypeParser('application/json');
  app.addContentTypeParser('application/json', { parseAs: 'buffer', bodyLimit: MAX_BYTES }, (_request, body, done) =>
    done(null, body),
  );
}

/** Whether the sender knows the secret. The signature is HMAC-SHA256 in hex. */
export function isSignedBy(secret: string, body: Buffer | undefined, signature: string): boolean {
  return isSame(Buffer.from(signature, 'hex'), createHmac('sha256', secret).update(body ?? '').digest());
}

/** Takes the same time wherever the two differ. */
export function isSame(a: Buffer, b: Buffer): boolean {
  return a.length === b.length && timingSafeEqual(a, b);
}
