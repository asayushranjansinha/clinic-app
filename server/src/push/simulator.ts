// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import { spawn } from 'node:child_process';
import type { OutgoingPush, PushSender } from './sender.ts';

/** As in the app's app.json. */
const APP_ID = 'com.clinicapp.sample';

/**
 * Shows notifications on the iPhone simulator of this Mac, without Expo or Apple. Development only.
 * The shape is the one Expo's own notifications arrive in.
 */
export const simulatorSender: PushSender = {
  async send(messages) {
    for (const message of messages) await show(message);
    return messages.map(() => ({ outcome: 'sent', ticketId: null }));
  },
  findReceipts: async () => [],
};

function show({ title, body, link }: OutgoingPush): Promise<void> {
  console.log(`[development] Notification: ${title} | ${body} | ${link}`);
  return new Promise((resolve) => {
    const child = spawn('xcrun', ['simctl', 'push', 'booted', APP_ID, '-'], { stdio: ['pipe', 'ignore', 'inherit'] });
    // Without a simulator, the line in the log has to do.
    child.on('error', () => resolve());
    child.on('close', () => resolve());
    child.stdin.on('error', () => {});
    child.stdin.end(JSON.stringify({ aps: { alert: { title, body }, sound: 'default' }, body: { url: link } }));
  });
}
