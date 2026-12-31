// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

// Shows the messages the clinic sends, and with --submit asks WhatsApp to approve them.
// Names after --submit limit it to those: --submit visit_booked_v1 visit_moved_v1
import { LANGUAGE, render, TEMPLATES, type MessageKind } from '../src/modules/messages/templates.ts';
import { GRAPH_URL } from '../src/whatsapp/cloud-api.ts';
import { LOGIN_CODE_TEMPLATE } from '../src/whatsapp/login-code.ts';

const kinds = Object.keys(TEMPLATES) as MessageKind[];
for (const kind of kinds) console.log(`${TEMPLATES[kind].name}\n  ${render(kind, [...TEMPLATES[kind].example])}\n`);
console.log(`${LOGIN_CODE_TEMPLATE}\n  Worded by WhatsApp: the code, a warning not to share it, and a copy button.\n`);

if (process.argv.includes('--submit')) {
  const { WHATSAPP_TOKEN, WHATSAPP_ACCOUNT_ID } = process.env;
  if (!WHATSAPP_TOKEN || !WHATSAPP_ACCOUNT_ID) throw new Error('Set WHATSAPP_TOKEN and WHATSAPP_ACCOUNT_ID in server/.env.');
  const templates = [
    ...kinds.map((kind) => ({
      name: TEMPLATES[kind].name,
      language: LANGUAGE,
      category: 'UTILITY',
      components: [{ type: 'BODY', text: TEMPLATES[kind].body, example: { body_text: [TEMPLATES[kind].example] } }],
    })),
    {
      name: LOGIN_CODE_TEMPLATE,
      language: LANGUAGE,
      category: 'AUTHENTICATION',
      components: [
        { type: 'BODY', add_security_recommendation: true },
        { type: 'FOOTER', code_expiration_minutes: 5 },
        { type: 'BUTTONS', buttons: [{ type: 'OTP', otp_type: 'COPY_CODE', text: 'Copy code' }] },
      ],
    },
  ];
  const names = process.argv.slice(process.argv.indexOf('--submit') + 1);
  const unknown = names.filter((name) => !templates.some((template) => template.name === name));
  if (unknown.length > 0) throw new Error(`No such message: ${unknown.join(', ')}`);
  for (const template of templates.filter(({ name }) => names.length === 0 || names.includes(name))) {
    const response = await fetch(`${GRAPH_URL}/${WHATSAPP_ACCOUNT_ID}/message_templates`, {
      method: 'POST',
      headers: { authorization: `Bearer ${WHATSAPP_TOKEN}`, 'content-type': 'application/json' },
      body: JSON.stringify(template),
    });
    const reply = (await response.json()) as { status?: string; error?: { message: string; error_user_msg?: string } };
    console.log(`${template.name}: ${reply.status ?? reply.error?.error_user_msg ?? reply.error?.message}`);
  }
} else {
  console.log('Nothing was submitted. Add --submit to ask WhatsApp for approval.');
}
