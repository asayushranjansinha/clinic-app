// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

/** Something to send, in wording WhatsApp has approved. */
export interface OutgoingTemplate {
  /** With the country code, as in "+919800000000". */
  to: string;
  template: {
    name: string;
    language: string;
    params: string[];
    /** Set for a login code, which WhatsApp also puts on a copy button. */
    copyCode?: string;
  };
  /** Comes back in delivery reports. */
  reference?: string;
}

/**
 * - sent: WhatsApp accepted it.
 * - refused: it certainly did not go out. `retry` says whether a later try could work.
 * - unknown: no clear answer came, so it may have gone out.
 */
export type SendResult =
  | { outcome: 'sent'; providerId: string | null }
  | { outcome: 'refused'; retry: boolean; error: string }
  | { outcome: 'unknown' };

/** Never throws: every way it can end is a result. */
export type MessageSender = (message: OutgoingTemplate) => Promise<SendResult>;

/** For a server without WhatsApp. Nothing is written down, as the message names a real person. */
export const noSender: MessageSender = async () => ({ outcome: 'refused', retry: false, error: 'not_connected' });

/** Stands in until WhatsApp is connected, and shows what would have been sent. Development only. */
export const logSender: MessageSender = async ({ to, template }) => {
  console.log(`[development] WhatsApp to ${to}, ${template.name}: ${template.params.join(' | ')}`);
  return { outcome: 'sent', providerId: null };
};
