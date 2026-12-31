// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import { AppError } from '../common/errors.ts';
import type { CodeSender } from '../modules/auth/login-codes.service.ts';
import { LANGUAGE } from '../modules/messages/templates.ts';
import type { MessageSender } from './sender.ts';

/** WhatsApp writes the wording of login codes itself. Only the name is ours. */
export const LOGIN_CODE_TEMPLATE = 'login_code_v1';

/** Login codes skip the queue: they are wanted now, and are never stored in readable form. */
export function whatsAppCodeSender(send: MessageSender): CodeSender {
  return async (phone, code) => {
    const template = { name: LOGIN_CODE_TEMPLATE, language: LANGUAGE, params: [code], copyCode: code };
    const result = await send({ to: phone, template });
    if (result.outcome !== 'refused') return;
    console.error(`WhatsApp refused a login code. ${result.error}`);
    throw new AppError('internal', 'We could not send your code. Please try again soon or call the clinic.');
  };
}
