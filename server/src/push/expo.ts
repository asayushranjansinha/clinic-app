// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import { z } from 'zod';
import type { OutgoingPush, PushReceipt, PushResult, PushSender } from './sender.ts';

const API = 'https://exp.host/--/api/v2/push';
const TIMEOUT_MS = 15_000;
/** Expo takes no more in one request. */
const MOST_MESSAGES = 100;
const MOST_RECEIPTS = 1000;
const GONE = 'DeviceNotRegistered';

const problem = z.object({
  status: z.literal('error'),
  message: z.string().default(''),
  details: z.object({ error: z.string().optional() }).optional(),
});
const ticketsReply = z.object({
  data: z.array(z.discriminatedUnion('status', [z.object({ status: z.literal('ok'), id: z.string() }), problem])),
});
const receiptsReply = z.object({
  data: z.record(z.string(), z.discriminatedUnion('status', [z.object({ status: z.literal('ok') }), problem])),
});

/**
 * Sends through Expo, which passes everything on to Apple and Google.
 * https://docs.expo.dev/push-notifications/sending-notifications/
 */
export function expoSender(accessToken?: string, request: typeof fetch = fetch): PushSender {
  const post = (path: string, body: unknown) =>
    request(`${API}/${path}`, {
      method: 'POST',
      headers: {
        accept: 'application/json',
        'content-type': 'application/json',
        ...(accessToken && { authorization: `Bearer ${accessToken}` }),
      },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });

  async function sendSome(messages: OutgoingPush[]): Promise<PushResult[]> {
    const all = (result: PushResult) => messages.map(() => result);
    try {
      const response = await post('send', messages.map(payloadOf));
      if (!response.ok) {
        const retry = response.status === 429 || response.status >= 500;
        return all({ outcome: 'refused', retry, error: `Expo answered ${response.status}` });
      }
      const reply = ticketsReply.safeParse(await response.json());
      if (!reply.success || reply.data.data.length !== messages.length) return all({ outcome: 'unknown' });
      return reply.data.data.map((ticket): PushResult => {
        if (ticket.status === 'ok') return { outcome: 'sent', ticketId: ticket.id };
        if (ticket.details?.error === GONE) return { outcome: 'gone' };
        return { outcome: 'refused', retry: false, error: describe(ticket) };
      });
    } catch {
      return all({ outcome: 'unknown' });
    }
  }

  return {
    async send(messages) {
      const results: PushResult[] = [];
      for (const some of inGroups(messages, MOST_MESSAGES)) results.push(...(await sendSome(some)));
      return results;
    },
    async findReceipts(ticketIds) {
      const receipts: PushReceipt[] = [];
      for (const ids of inGroups(ticketIds, MOST_RECEIPTS)) {
        const response = await post('getReceipts', { ids });
        if (!response.ok) throw new Error(`Expo answered ${response.status} when asked for receipts.`);
        const { data } = receiptsReply.parse(await response.json());
        for (const [ticketId, receipt] of Object.entries(data)) {
          const isProblem = receipt.status === 'error';
          const gone = isProblem && receipt.details?.error === GONE;
          receipts.push({ ticketId, gone, error: isProblem && !gone ? describe(receipt) : null });
        }
      }
      return receipts;
    },
  };
}

function payloadOf({ id, token, title, body, link, expiresAt }: OutgoingPush): object {
  return {
    to: token,
    title,
    body,
    data: { url: link },
    sound: 'default',
    priority: 'high',
    ttl: Math.max(0, Math.floor((expiresAt.getTime() - Date.now()) / 1000)),
    collapseId: id,
  };
}

/** The code only: Expo's message can repeat the phone's token. */
const describe = ({ details }: z.infer<typeof problem>) => details?.error ?? 'Refused without a reason';

function inGroups<Item>(items: Item[], size: number): Item[][] {
  return Array.from({ length: Math.ceil(items.length / size) }, (_, index) => items.slice(index * size, (index + 1) * size));
}
