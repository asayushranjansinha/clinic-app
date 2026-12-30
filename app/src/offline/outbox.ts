// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import { uuidv7 } from '@clinic/shared';
import { ApiError, OFFLINE_MESSAGE } from '@/api/client';
import { sessionStore } from '@/session/session-store';
import type { Change, OfflineInputs, OfflineType } from './changes';
import { connection } from './connection';
import { database } from './database';

/** Answers that will not change by sending the same thing again. */
const REFUSALS = new Set(['invalid_input', 'not_allowed', 'not_found', 'conflict']);
/** A change the server keeps failing on must not hold up the ones behind it for ever. */
const MAX_FAILURES = 5;

/**
 * Changes on their way to the server. Each is written to the phone first and sent in
 * order, so losing the connection, or the app closing, loses nothing.
 */
class Outbox {
  #userId: string | null = null;
  #changes: readonly Change[] = [];
  #sending: Promise<void> | null = null;
  /** The refusals of this run, for the person still looking at the form. */
  readonly #refusals = new Map<string, ApiError>();
  readonly #listeners = new Set<() => void>();

  constructor() {
    sessionStore.subscribe(() => this.#follow());
  }

  readonly subscribe = (listener: () => void): (() => void) => {
    this.#listeners.add(listener);
    return () => this.#listeners.delete(listener);
  };

  /** This person's changes, the oldest first. */
  readonly getAll = (): readonly Change[] => this.#changes;

  waiting(): Change[] {
    return this.#changes.filter(({ problem }) => problem === null);
  }

  /**
   * Keeps a change and sends it if possible. Without internet it returns at once, and the
   * change goes later. When refused, it throws while `isWatched`; otherwise the change
   * stays with its problem for the person to find.
   */
  async add<Type extends OfflineType>(
    type: Type,
    input: OfflineInputs[Type],
    { about, isWatched }: { about: string; isWatched: () => boolean },
  ): Promise<void> {
    if (!this.#userId) throw new ApiError('signed_out', 'Please sign in again.');
    const id = uuidv7();
    database().runSync('INSERT INTO outbox (id, user_id, type, input, about, made_at) VALUES (?, ?, ?, ?, ?, ?)', [
      id,
      this.#userId,
      type,
      JSON.stringify(input),
      about,
      Date.now(),
    ]);
    this.#load();
    if (!connection.isOnline()) return;

    await this.send();
    // A round that was just ending may have missed it.
    if (this.waiting().some((change) => change.id === id)) await this.send();
    const refusal = this.#refusals.get(id);
    this.#refusals.delete(id);
    if (refusal && isWatched()) {
      this.remove(id);
      throw refusal;
    }
  }

  /** Sends what is waiting, or throws. For what may build on an earlier change. */
  async sendFirst(): Promise<void> {
    if (this.waiting().length > 0) await this.send();
    if (this.waiting().length > 0) throw new ApiError('offline', OFFLINE_MESSAGE);
  }

  /** Sends what is waiting, in order. Calls made meanwhile share the same round. */
  send(): Promise<void> {
    this.#sending ??= this.#sendAll().finally(() => {
      this.#sending = null;
    });
    return this.#sending;
  }

  /** Gives a refused change another chance. */
  async retry(id: string): Promise<void> {
    database().runSync('UPDATE outbox SET problem = NULL, failures = 0 WHERE id = ?', [id]);
    this.#load();
    await this.send();
    this.#refusals.delete(id);
  }

  remove(id: string): void {
    database().runSync('DELETE FROM outbox WHERE id = ?', [id]);
    this.#load();
  }

  async #sendAll(): Promise<void> {
    const userId = this.#userId;
    for (;;) {
      const [next] = this.waiting();
      if (!next || this.#userId !== userId) return;
      try {
        await this.#sendOne(next);
        this.remove(next.id);
      } catch (error) {
        if (!(error instanceof ApiError) || !this.#settle(next.id, error)) return;
      }
    }
  }

  #sendOne({ id, type, input, madeAt }: Change): Promise<unknown> {
    // How long it waited, because the phone's clock may be wrong but still counts seconds well.
    const waitedSeconds = Math.max(0, Math.round((Date.now() - madeAt) / 1000));
    return sessionStore.call('/v1/operations', { method: 'POST', body: { id, type, input, waitedSeconds } });
  }

  /** Decides what a failure means. Returns whether the changes behind it may go on. */
  #settle(id: string, error: ApiError): boolean {
    if (error.code === 'internal') {
      database().runSync('UPDATE outbox SET failures = failures + 1 WHERE id = ?', [id]);
      const row = database().getFirstSync<{ failures: number }>('SELECT failures FROM outbox WHERE id = ?', [id]);
      if ((row?.failures ?? 0) < MAX_FAILURES) return false;
    } else if (!REFUSALS.has(error.code)) {
      return false;
    }
    this.#refusals.set(id, error);
    database().runSync('UPDATE outbox SET problem = ? WHERE id = ?', [error.message, id]);
    this.#load();
    return true;
  }

  /** Shows the changes of whoever is signed in now. */
  #follow(): void {
    const state = sessionStore.getState();
    // On the patient side a doctor is only a patient, so what they did as staff waits until they are staff again.
    const isStaff = state.status === 'signedIn' && state.session.audience === 'staff';
    const userId = isStaff ? state.session.user.id : null;
    if (userId === this.#userId) return;
    this.#userId = userId;
    this.#refusals.clear();
    this.#load();
  }

  #load(): void {
    const rows = this.#userId
      ? database().getAllSync<Omit<Change, 'input'> & { input: string }>(
          'SELECT id, type, input, about, made_at AS madeAt, problem FROM outbox WHERE user_id = ? ORDER BY seq',
          [this.#userId],
        )
      : [];
    this.#changes = rows.map((row) => ({ ...row, input: JSON.parse(row.input) }) as Change);
    for (const listener of this.#listeners) listener();
  }
}

export const outbox = new Outbox();
