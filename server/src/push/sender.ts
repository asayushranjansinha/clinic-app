// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

/** What appears on a phone. Anyone near it can read this, so it never says what is being treated. */
export interface PushContent {
  title: string;
  body: string;
  /** The page of the app that opens on a tap, such as "/my/visits/…". */
  link: string;
}

export interface OutgoingPush extends PushContent {
  /** The same for every try, so that a repeat replaces the first one instead of adding to it. */
  id: string;
  token: string;
  /** No use to anyone after this. */
  expiresAt: Date;
}

/**
 * - sent: the push service took it on. The ticket tells later how it went.
 * - gone: the app is no longer on that phone.
 * - refused: it certainly did not go out. `retry` says whether a later try could work.
 * - unknown: no clear answer came, so it may have gone out.
 */
export type PushResult =
  | { outcome: 'sent'; ticketId: string | null }
  | { outcome: 'gone' }
  | { outcome: 'refused'; retry: boolean; error: string }
  | { outcome: 'unknown' };

export interface PushReceipt {
  ticketId: string;
  gone: boolean;
  /** Set when the phone's maker refused it. */
  error: string | null;
}

/** A way to reach phones. Any provider can stand behind this. */
export interface PushSender {
  /** One result for each message, in the same order. Never throws. */
  send(messages: OutgoingPush[]): Promise<PushResult[]>;
  /** How earlier messages went. Leaves out those that are not known yet. */
  findReceipts(ticketIds: string[]): Promise<PushReceipt[]>;
}
