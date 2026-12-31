// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import type { FastifyBaseLogger } from 'fastify';
import { repeat } from '../../common/repeat.ts';
import { minutesBeforeRetry } from '../../common/retry.ts';
import type { Pool, Queryable } from '../../db/pool.ts';
import type { PushContent, PushSender } from '../../push/sender.ts';
import * as notifications from './notifications.repository.ts';

const CHECK_MS = 5_000;
const RECEIPTS_CHECK_MS = 5 * 60 * 1000;
const CLEANUP_MS = 24 * 60 * 60 * 1000;

/** Well past the time a request may take, so one being sent right now is never touched. */
const CUT_OFF_AFTER_MINUTES = 5;
/** Expo knows by then how it went, and forgets it after a day. */
const RECEIPT_AFTER_MINUTES = 15;
const TICKET_HOURS = 24;
const KEEP_DAYS = 30;

/**
 * - sent: at least one phone was reached.
 * - unreachable: there is no phone to reach, or it was refused for good.
 * - refused: not now, but later may work.
 * - unknown: it may have arrived, so only the same notification may be tried again.
 */
export type NotifyResult = { outcome: 'sent' | 'unreachable' | 'unknown' } | { outcome: 'refused'; error: string };

/** Shows something on every phone where a person uses this side of the app. */
export async function notify(
  db: Queryable,
  push: PushSender,
  reader: notifications.Reader,
  { id, title, body, link, expiresAt }: PushContent & { id: string; expiresAt: Date },
): Promise<NotifyResult> {
  const tokens = await notifications.listTokens(db, reader);
  if (tokens.length === 0) return { outcome: 'unreachable' };
  const results = await push.send(tokens.map((token) => ({ id, token, title, body, link, expiresAt })));
  const gone = tokens.filter((_, index) => results[index]?.outcome === 'gone');
  if (gone.length > 0) await notifications.forgetTokens(db, gone);
  for (const [index, result] of results.entries()) {
    if (result.outcome === 'sent' && result.ticketId) await notifications.insertTicket(db, result.ticketId, tokens[index]!);
  }
  if (results.some(({ outcome }) => outcome === 'sent')) return { outcome: 'sent' };
  if (results.some(({ outcome }) => outcome === 'unknown')) return { outcome: 'unknown' };
  const passing = results.find((result) => result.outcome === 'refused' && result.retry);
  return passing?.outcome === 'refused' ? { outcome: 'refused', error: passing.error } : { outcome: 'unreachable' };
}

/** Sends every notification that is due. Returns how many reached a phone's push service. */
export async function notifyDue(db: Pool, push: PushSender): Promise<number> {
  await notifications.tidyQueue(db, CUT_OFF_AFTER_MINUTES);
  let sent = 0;
  for (let next = await notifications.takeNext(db); next; next = await notifications.takeNext(db)) {
    await notifications.skipRepeats(db, next);
    const result = await notify(db, push, next, next);
    if (result.outcome === 'sent') {
      await notifications.finish(db, next.id, 'sent', null);
      sent += 1;
      continue;
    }
    const error = result.outcome === 'refused' ? result.error : result.outcome === 'unknown' ? 'no_answer' : 'unreachable';
    const wait = minutesBeforeRetry(next.attempts);
    if (result.outcome === 'unreachable' || wait === undefined) await notifications.finish(db, next.id, 'failed', error);
    else await notifications.tryLater(db, next.id, error, wait);
  }
  return sent;
}

/** Learns which phones no longer have the app, so that nothing more is sent to them. */
export async function readReceipts(db: Queryable, push: PushSender, log: Pick<FastifyBaseLogger, 'warn'>): Promise<void> {
  const tickets = await notifications.listTickets(db, RECEIPT_AFTER_MINUTES);
  if (tickets.length === 0) return;
  const receipts = await push.findReceipts(tickets.map(({ id }) => id));
  const gone = new Set(receipts.filter((receipt) => receipt.gone).map(({ ticketId }) => ticketId));
  if (gone.size > 0) await notifications.forgetTokens(db, tickets.filter(({ id }) => gone.has(id)).map(({ token }) => token));
  // Such as an expired key, which would otherwise go unnoticed.
  for (const { error } of receipts) if (error) log.warn({ error }, 'A notification was refused');
  await notifications.deleteTickets(db, receipts.map(({ ticketId }) => ticketId), TICKET_HOURS);
}

/** Keeps notifications going out while the server runs. Returns a function that stops them. */
export function startNotifications(db: Pool, push: PushSender, log: FastifyBaseLogger): () => Promise<void> {
  const jobs = [
    repeat(CHECK_MS, () => notifyDue(db, push), log),
    repeat(RECEIPTS_CHECK_MS, () => readReceipts(db, push, log), log),
    repeat(CLEANUP_MS, () => notifications.deleteOld(db, KEEP_DAYS), log),
  ];
  return async () => void (await Promise.all(jobs.map((stop) => stop())));
}
