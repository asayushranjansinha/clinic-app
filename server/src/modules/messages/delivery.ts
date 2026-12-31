// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import type { FastifyBaseLogger } from 'fastify';
import type { Pool } from '../../db/pool.ts';
import type { MessageSender } from '../../whatsapp/sender.ts';
import * as messages from './messages.repository.ts';
import { queueReminders } from './messages.service.ts';
import { LANGUAGE, TEMPLATES } from './templates.ts';

const CHECK_MS = 5_000;
const REMINDER_CHECK_MS = 5 * 60 * 1000;

/** Well past the time a request may take, so a message being sent right now is never touched. */
const INTERRUPTED_AFTER_MINUTES = 5;

/** Minutes to wait after each refusal. After the last one the message is given up. */
const RETRY_AFTER_MINUTES = [1, 5, 15, 30, 60];

/** Sends everything that is due, one by one. Returns how many were handed over. */
export async function deliverDue(pool: Pool, send: MessageSender): Promise<number> {
  await messages.failInterrupted(pool, INTERRUPTED_AFTER_MINUTES);
  await messages.skipOutdated(pool);
  let sent = 0;
  for (let next = await messages.takeNext(pool); next; next = await messages.takeNext(pool)) {
    const { id, kind, phone, params, attempts } = next;
    const template = { name: TEMPLATES[kind].name, language: LANGUAGE, params };
    const result = await send({ to: phone, template, reference: id });
    if (result.outcome === 'sent') {
      await messages.markSent(pool, id, result.providerId);
      sent += 1;
      continue;
    }
    const wait = RETRY_AFTER_MINUTES[attempts - 1];
    // Without an answer the message may have arrived, and patients should not get it twice.
    if (result.outcome === 'refused' && result.retry && wait !== undefined) {
      await messages.tryLater(pool, id, result.error, wait);
    } else {
      await messages.markFailed(pool, id, result.outcome === 'refused' ? result.error : 'no_answer');
    }
  }
  return sent;
}

/** Keeps messages going out while the server runs. Returns a function that finishes the current one and stops. */
export function startDelivery(pool: Pool, send: MessageSender, log: FastifyBaseLogger): () => Promise<void> {
  const jobs = [
    repeat(CHECK_MS, () => deliverDue(pool, send), log),
    repeat(REMINDER_CHECK_MS, () => queueReminders(pool), log),
  ];
  return async () => void (await Promise.all(jobs.map((stop) => stop())));
}

/** Runs a job again and again, never two at once. */
function repeat(everyMs: number, job: () => Promise<unknown>, log: FastifyBaseLogger): () => Promise<void> {
  let stopped = false;
  let timer: NodeJS.Timeout | undefined;
  let running = Promise.resolve();
  const run = async () => {
    try {
      await job();
    } catch (error) {
      log.error(error);
    }
    if (!stopped) schedule(everyMs);
  };
  const schedule = (delayMs: number) => {
    timer = setTimeout(() => (running = run()), delayMs);
    timer.unref();
  };
  schedule(0);
  return () => {
    stopped = true;
    clearTimeout(timer);
    return running;
  };
}
