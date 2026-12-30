// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import { database } from './database';

const KEEP_MS = 14 * 24 * 60 * 60 * 1000;

/** Copies of what the server said, by key, for when it cannot be asked. */
export const saved = {
  put(key: string, body: unknown): void {
    database().runSync('INSERT OR REPLACE INTO saved (key, body, saved_at) VALUES (?, ?, ?)', [
      key,
      JSON.stringify(body),
      Date.now(),
    ]);
  },

  /** Saves many copies as one write. */
  putAll(entries: readonly (readonly [key: string, body: unknown])[]): void {
    if (entries.length === 0) return;
    database().withTransactionSync(() => {
      for (const [key, body] of entries) saved.put(key, body);
    });
  },

  get<T>(key: string): T | null {
    const row = database().getFirstSync<{ body: string }>('SELECT body FROM saved WHERE key = ?', [key]);
    return row && (JSON.parse(row.body) as T);
  },

  /** Everything whose key starts with `prefix`, which must hold no wildcard. The newest ids come first. */
  list<T>(prefix: string): T[] {
    return database()
      .getAllSync<{ body: string }>("SELECT body FROM saved WHERE key LIKE ? || '%' ORDER BY key DESC", [prefix])
      .map(({ body }) => JSON.parse(body) as T);
  },

  isFresh(key: string, maxAgeMs: number): boolean {
    const since = Date.now() - maxAgeMs;
    return database().getFirstSync('SELECT 1 FROM saved WHERE key = ? AND saved_at > ?', [key, since]) !== null;
  },

  deleteOld(): void {
    database().runSync('DELETE FROM saved WHERE saved_at < ?', [Date.now() - KEEP_MS]);
  },

  /** For when someone signs out. Changes that were not sent stay, and belong to that person. */
  deleteAll(): void {
    database().runSync('DELETE FROM saved');
  },
};
