// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import { getRandomBytes } from 'expo-crypto';
import * as SecureStore from 'expo-secure-store';
import { deleteDatabaseSync, openDatabaseSync, type SQLiteDatabase } from 'expo-sqlite';

const NAME = 'clinic.db';
const KEY = 'databaseKey';

/** `saved` holds copies of what the server said. `outbox` holds changes it has not answered yet. */
const TABLES = `
  CREATE TABLE IF NOT EXISTS saved (key text PRIMARY KEY, body text NOT NULL, saved_at integer NOT NULL) WITHOUT ROWID;
  CREATE TABLE IF NOT EXISTS outbox (
    seq integer PRIMARY KEY AUTOINCREMENT,
    id text NOT NULL UNIQUE,
    user_id text NOT NULL,
    type text NOT NULL,
    input text NOT NULL,
    about text NOT NULL,
    made_at integer NOT NULL,
    failures integer NOT NULL DEFAULT 0,
    problem text
  );`;

/** Raised whenever a reply of the server changes shape, so an updated app never reads an old copy. */
const COPIES_VERSION = 3;

let open: SQLiteDatabase | null = null;

/** The phone's own database, encrypted with a key that never leaves the phone's secure storage. */
export function database(): SQLiteDatabase {
  open ??= openWith(readKey());
  return open;
}

function readKey(): string {
  const existing = SecureStore.getItem(KEY);
  if (existing) return existing;
  const key = Array.from(getRandomBytes(32), (byte) => byte.toString(16).padStart(2, '0')).join('');
  SecureStore.setItem(KEY, key, { keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY });
  return key;
}

function openWith(key: string): SQLiteDatabase {
  const db = openDatabaseSync(NAME);
  try {
    db.execSync(`PRAGMA key = "x'${key}'"; PRAGMA journal_mode = WAL; PRAGMA synchronous = FULL; ${TABLES}`);
    dropOldCopies(db);
    return db;
  } catch (error) {
    db.closeSync();
    // A file made with another key, such as one from a backup of an old phone, can never be read again.
    if (!/not a database/i.test(String(error))) throw error;
    deleteDatabaseSync(NAME);
    return openWith(key);
  }
}

function dropOldCopies(db: SQLiteDatabase): void {
  const { user_version: version } = db.getFirstSync<{ user_version: number }>('PRAGMA user_version')!;
  if (version !== COPIES_VERSION) db.execSync(`DELETE FROM saved; PRAGMA user_version = ${COPIES_VERSION};`);
}
