// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import type { z } from 'zod';
import { GatewayError } from './gateway.ts';

const TIMEOUT_MS = 10_000;

/** How PhonePe answers when asked about something it has never seen. */
const NO_CONTENT = 204;
/** Refusals that pass: too many requests, or the same request still being worked on. */
const PASSING = new Set([408, 409, 429]);

export interface GatewayRequest {
  method: 'GET' | 'POST';
  headers: Record<string, string>;
  /** Sent as JSON, or as a form when it already is one. */
  body?: object | URLSearchParams;
}

/** Asks a payment provider something and checks the shape of its answer. */
export async function askGateway<Reply>(
  request: typeof fetch,
  url: string,
  { method, headers, body }: GatewayRequest,
  { reply: schema, reasonOf }: { reply: z.ZodType<Reply>; reasonOf: (reply: unknown) => string | undefined },
): Promise<Reply> {
  // Spelled out because PhonePe refuses the charset that fetch would add to a form.
  const isForm = body instanceof URLSearchParams;
  const contentType = isForm ? 'application/x-www-form-urlencoded' : 'application/json';
  let response: Response;
  let reply: unknown = null;
  try {
    response = await request(url, {
      method,
      headers: { ...(body && { 'content-type': contentType }), ...headers },
      ...(body && { body: isForm ? body.toString() : JSON.stringify(body) }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (response.status !== NO_CONTENT) reply = await response.json();
  } catch {
    throw new GatewayError('The payment provider did not answer.', { isFinal: false });
  }
  const { status } = response;
  if (status === NO_CONTENT) throw new GatewayError('The payment provider does not know this.', { isFinal: true, status });
  if (!response.ok) {
    // A wrong key is the clinic's to put right. It says nothing about the payment.
    const isFinal = status >= 400 && status < 500 && status !== 401 && !PASSING.has(status);
    throw new GatewayError(reasonOf(reply) ?? `The payment provider answered ${status}.`, { isFinal, status });
  }
  const parsed = schema.safeParse(reply);
  if (!parsed.success) throw new GatewayError('The payment provider sent an answer we do not know.', { isFinal: false });
  return parsed.data;
}
