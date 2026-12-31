// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import type { FastifyBaseLogger } from 'fastify';
import { repeat } from '../../common/repeat.ts';
import { minutesBeforeRetry } from '../../common/retry.ts';
import type { Pool } from '../../db/pool.ts';
import type { PushSender } from '../../push/sender.ts';
import type { MessageSender } from '../../whatsapp/sender.ts';
import { notify } from '../notifications/delivery.ts';
import * as messages from './messages.repository.ts';
import { queueReminders } from './messages.service.ts';
import { clinicNameIn, LANGUAGE, renderInApp, TEMPLATES } from './templates.ts';

const CHECK_MS = 5_000;
const REMINDER_CHECK_MS = 5 * 60 * 1000;

/** Well past the time a request may take, so a message being sent right now is never touched. */
const INTERRUPTED_AFTER_MINUTES = 5;

/** The two ways to reach a patient. */
export interface Channels {
  push: PushSender;
  whatsApp: MessageSender;
}

/** Sends everything that is due, one by one. Returns how many were handed over. */
export async function deliverDue(pool: Pool, channels: Channels): Promise<number> {
  await messages.failInterrupted(pool, INTERRUPTED_AFTER_MINUTES);
  await messages.skipOutdated(pool);
  let sent = 0;
  for (let next = await messages.takeNext(pool); next; next = await messages.takeNext(pool)) {
    const result = await deliver(pool, channels, next);
    if (result.outcome === 'sent') {
      sent += 1;
      continue;
    }
    const wait = result.retry ? minutesBeforeRetry(next.attempts) : undefined;
    if (wait === undefined) await messages.markFailed(pool, next.id, result.error);
    else await messages.tryLater(pool, next.id, result.error, wait);
  }
  return sent;
}

type Delivery = { outcome: 'sent' } | { outcome: 'failed'; retry: boolean; error: string };

/** The app first, as it costs nothing. WhatsApp only when the app certainly did not show it. */
async function deliver(pool: Pool, { push, whatsApp }: Channels, message: messages.Outgoing): Promise<Delivery> {
  const { id, kind, appointmentId, userId, phone, params, expiresAt } = message;
  let refusal: Delivery = { outcome: 'failed', retry: false, error: 'unreachable' };
  if (userId) {
    const body = renderInApp(kind, params);
    const content = { id, title: clinicNameIn(kind, params), body, link: `/my/visits/${appointmentId}`, expiresAt };
    const shown = await notify(pool, push, { userId, audience: 'patient' }, content);
    if (shown.outcome === 'sent') {
      await messages.markShown(pool, id, body);
      return { outcome: 'sent' };
    }
    // It may be on the phone already. A second notification replaces the first, but WhatsApp would add to it.
    if (shown.outcome === 'unknown') return { outcome: 'failed', retry: true, error: 'no_answer' };
    if (shown.outcome === 'refused') refusal = { outcome: 'failed', retry: true, error: shown.error };
  }
  if (!phone) return refusal;

  const template = { name: TEMPLATES[kind].name, language: LANGUAGE, params };
  const result = await whatsApp({ to: phone, template, reference: id });
  if (result.outcome === 'sent') {
    await messages.markSent(pool, id, result.providerId);
    return { outcome: 'sent' };
  }
  // Without an answer the message may have arrived, and patients should not get it twice.
  if (result.outcome === 'unknown') return { outcome: 'failed', retry: false, error: 'no_answer' };
  return { outcome: 'failed', retry: result.retry, error: result.error };
}

/** Keeps messages going out while the server runs. Returns a function that finishes the current one and stops. */
export function startDelivery(pool: Pool, channels: Channels, log: FastifyBaseLogger): () => Promise<void> {
  const jobs = [
    repeat(CHECK_MS, () => deliverDue(pool, channels), log),
    repeat(REMINDER_CHECK_MS, () => queueReminders(pool), log),
  ];
  return async () => void (await Promise.all(jobs.map((stop) => stop())));
}
