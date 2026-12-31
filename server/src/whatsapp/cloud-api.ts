// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import { z } from 'zod';
import type { MessageSender, OutgoingTemplate, SendResult } from './sender.ts';

export const GRAPH_URL = 'https://graph.facebook.com/v27.0';
const TIMEOUT_MS = 20_000;

const acceptedReply = z.object({ messages: z.array(z.object({ id: z.string() })).min(1) });
const errorReply = z.object({ error: z.object({ code: z.number(), message: z.string().default('') }) });

/**
 * Refusals that say something about this one message or number: a retry would only be refused again.
 * Everything else, such as limits, outages or an expired key, may be put right before the message expires.
 * https://developers.facebook.com/documentation/business-messaging/whatsapp/support/error-codes
 */
const FINAL_ERRORS = new Set([
  100, 130403, 130497, 131008, 131009, 131021, 131026, 131030, 131047, 131049, 131050, 131051, 131062, 132000, 132005,
  132007, 132012, 132016, 132018,
]);

/** Failures to connect at all, so WhatsApp never saw the message. */
const NOT_CONNECTED = new Set(['ENOTFOUND', 'EAI_AGAIN', 'ECONNREFUSED', 'EHOSTUNREACH', 'ENETUNREACH', 'UND_ERR_CONNECT_TIMEOUT']);

/** Sends through Meta's WhatsApp Cloud API. */
export function cloudApiSender(
  { token, phoneNumberId }: { token: string; phoneNumberId: string },
  request: typeof fetch = fetch,
): MessageSender {
  return async (message) => {
    let response: Response;
    let reply: unknown;
    try {
      response = await request(`${GRAPH_URL}/${phoneNumberId}/messages`, {
        method: 'POST',
        headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
        body: JSON.stringify(payloadOf(message)),
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      reply = await response.json();
    } catch (error) {
      const code = (error as { cause?: { code?: string } }).cause?.code ?? '';
      return NOT_CONNECTED.has(code) ? { outcome: 'refused', retry: true, error: code } : { outcome: 'unknown' };
    }
    return response.ok ? readAccepted(reply) : readRefusal(reply);
  };
}

function payloadOf({ to, template, reference }: OutgoingTemplate): object {
  const text = (value: string) => ({ type: 'text', text: value });
  const components: object[] = [];
  if (template.params.length > 0) components.push({ type: 'body', parameters: template.params.map(text) });
  if (template.copyCode) {
    components.push({ type: 'button', sub_type: 'url', index: '0', parameters: [text(template.copyCode)] });
  }
  return {
    messaging_product: 'whatsapp',
    recipient_type: 'individual',
    to,
    type: 'template',
    template: { name: template.name, language: { code: template.language }, ...(components.length > 0 && { components }) },
    ...(reference && { biz_opaque_callback_data: reference }),
  };
}

function readAccepted(reply: unknown): SendResult {
  const accepted = acceptedReply.safeParse(reply);
  return accepted.success ? { outcome: 'sent', providerId: accepted.data.messages[0]!.id } : { outcome: 'unknown' };
}

function readRefusal(reply: unknown): SendResult {
  const refusal = errorReply.safeParse(reply);
  // An error page from something in between says nothing about the message.
  if (!refusal.success) return { outcome: 'unknown' };
  const { code, message } = refusal.data.error;
  return { outcome: 'refused', retry: !FINAL_ERRORS.has(code), error: `${code}: ${message}`.slice(0, 300) };
}
