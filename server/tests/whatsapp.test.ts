// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { cloudApiSender } from '../src/whatsapp/cloud-api.ts';
import { whatsAppCodeSender } from '../src/whatsapp/login-code.ts';
import type { OutgoingTemplate, SendResult } from '../src/whatsapp/sender.ts';

const MESSAGE = { to: '+919800000009', template: { name: 'hello', language: 'en', params: ['Meera'] }, reference: 'ours' };

/** Sends one message to a Meta that answers like this. */
async function send(answer: () => Response, message: OutgoingTemplate = MESSAGE): Promise<{ result: SendResult; request: any }> {
  let request: any;
  const sender = cloudApiSender({ token: 'key', phoneNumberId: '42' }, async (url, options) => {
    request = { url, headers: options!.headers, body: JSON.parse(String(options!.body)) };
    return answer();
  });
  return { result: await sender(message), request };
}
const refusal = (code: number, status = 400) => () => Response.json({ error: { code, message: 'No' } }, { status });

test('a message goes out in the form Meta expects', async () => {
  const { result, request } = await send(() => Response.json({ messages: [{ id: 'wamid.1' }] }));
  assert.deepEqual(result, { outcome: 'sent', providerId: 'wamid.1' });
  assert.match(request.url, /\/42\/messages$/);
  assert.equal(request.headers.authorization, 'Bearer key');
  assert.deepEqual(request.body, {
    messaging_product: 'whatsapp',
    recipient_type: 'individual',
    to: '+919800000009',
    type: 'template',
    template: { name: 'hello', language: { code: 'en' }, components: [{ type: 'body', parameters: [{ type: 'text', text: 'Meera' }] }] },
    biz_opaque_callback_data: 'ours',
  });
});

test('refusals say whether trying again can help', async () => {
  for (const [code, retry] of [[130429, true], [190, true], [132001, true], [131030, false], [131026, false]] as const) {
    assert.deepEqual((await send(refusal(code))).result, { outcome: 'refused', retry, error: `${code}: No` });
  }
});

test('only a clear answer counts', async () => {
  const failing = (code: string) => () => {
    throw new TypeError('fetch failed', { cause: { code } });
  };
  assert.deepEqual((await send(failing('ENOTFOUND'))).result, { outcome: 'refused', retry: true, error: 'ENOTFOUND' });
  assert.deepEqual((await send(failing('ECONNRESET'))).result, { outcome: 'unknown' });
  assert.deepEqual((await send(() => new Response('<html>', { status: 502 }))).result, { outcome: 'unknown' });
  assert.deepEqual((await send(() => Response.json({}))).result, { outcome: 'unknown' });
});

test('a login code is in the text and on the button, and a refusal reaches the person', async () => {
  let sent: OutgoingTemplate | undefined;
  await whatsAppCodeSender(async (message) => ((sent = message), { outcome: 'sent', providerId: null }))('+919800000009', '123456');
  assert.deepEqual([sent!.template.params, sent!.template.copyCode], [['123456'], '123456']);
  const { request } = await send(() => Response.json({ messages: [{ id: 'x' }] }), sent);
  assert.deepEqual(request.body.template.components[1], {
    type: 'button',
    sub_type: 'url',
    index: '0',
    parameters: [{ type: 'text', text: '123456' }],
  });
  const refusing = whatsAppCodeSender(async () => ({ outcome: 'refused', retry: false, error: '131026: No' }));
  await assert.rejects(refusing('+919800000009', '123456'), /could not send your code/);
});
