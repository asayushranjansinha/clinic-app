// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import { createHmac, timingSafeEqual } from 'node:crypto';
import type { FastifyPluginAsync } from 'fastify';
import { z } from 'zod';
import { AppError } from '../../common/errors.ts';
import { applyReport } from './messages.repository.ts';

const statusSchema = z.object({
  id: z.string(),
  status: z.string(),
  biz_opaque_callback_data: z.string().optional(),
  errors: z.array(z.object({ code: z.number(), title: z.string().default('') })).default([]),
});
const eventSchema = z.object({
  entry: z.array(
    z.object({ changes: z.array(z.object({ value: z.object({ statuses: z.array(statusSchema).default([]) }) })) }),
  ),
});
const KNOWN = z.enum(['sent', 'delivered', 'read', 'failed']);
const config = { public: true };

/** Delivery reports from WhatsApp. Anyone can reach this address, so each one must carry Meta's signature. */
export const whatsAppWebhook: FastifyPluginAsync<{ appSecret: string; verifyToken: string }> = async (
  app,
  { appSecret, verifyToken },
) => {
  // The signature covers the exact bytes. This parser applies to these routes only.
  app.removeContentTypeParser('application/json');
  app.addContentTypeParser('application/json', { parseAs: 'buffer', bodyLimit: 3 * 1024 * 1024 }, (_request, body, done) =>
    done(null, body),
  );

  /** Meta calls this once, when the address is entered in its dashboard. */
  app.get<{ Querystring: Record<string, string | undefined> }>('/webhooks/whatsapp', { config }, async (request, reply) => {
    const { 'hub.mode': mode, 'hub.verify_token': token, 'hub.challenge': challenge } = request.query;
    if (mode !== 'subscribe' || !isSame(Buffer.from(String(token)), Buffer.from(verifyToken))) {
      throw new AppError('not_allowed', 'Wrong token.');
    }
    return reply.type('text/plain').send(String(challenge ?? ''));
  });

  app.post<{ Body: Buffer }>('/webhooks/whatsapp', { config }, async (request) => {
    const signature = String(request.headers['x-hub-signature-256'] ?? '').replace(/^sha256=/, '');
    const expected = createHmac('sha256', appSecret).update(request.body ?? '').digest();
    if (!isSame(Buffer.from(signature, 'hex'), expected)) throw new AppError('not_allowed', 'Wrong signature.');

    const event = eventSchema.safeParse(JSON.parse(request.body.toString('utf8')));
    // Other kinds of events are welcome but not used. Refusing them would make Meta send them again for days.
    if (!event.success) return { ok: true };
    const statuses = event.data.entry.flatMap(({ changes }) => changes.flatMap(({ value }) => value.statuses));
    for (const { id, status, biz_opaque_callback_data: reference, errors } of statuses) {
      const known = KNOWN.safeParse(status);
      if (!known.success) continue;
      const messageId = z.uuid().safeParse(reference).data ?? null;
      const error = errors[0] ? `${errors[0].code}: ${errors[0].title}`.slice(0, 300) : null;
      await applyReport(app.db, { providerId: id, messageId, status: known.data, error });
    }
    return { ok: true };
  });
};

function isSame(a: Buffer, b: Buffer): boolean {
  return a.length === b.length && timingSafeEqual(a, b);
}
