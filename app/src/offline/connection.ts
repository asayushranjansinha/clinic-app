// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

/**
 * How the last attempt to reach the clinic's server went. `untried` is before the first answer, and
 * after a while in the background. `unreachable` has internet, but the server is not answering.
 */
export type Reach = 'untried' | 'online' | 'unreachable' | 'noInternet';

class Connection {
  #reach: Reach = 'untried';
  readonly #listeners = new Set<() => void>();

  readonly subscribe = (listener: () => void): (() => void) => {
    this.#listeners.add(listener);
    return () => this.#listeners.delete(listener);
  };

  readonly reach = (): Reach => this.#reach;

  /** Whether asking the server is worth it. */
  readonly isOnline = (): boolean => this.#reach === 'online' || this.#reach === 'untried';

  answered(): void {
    this.#set('online');
  }

  failed(): void {
    if (this.#reach !== 'noInternet') this.#set('unreachable');
  }

  setInternet(hasInternet: boolean): void {
    if (!hasInternet) this.#set('noInternet');
    else if (this.#reach === 'noInternet') this.#set('unreachable');
  }

  /** The last answer is too old to rely on. */
  doubt(): void {
    if (this.#reach === 'online') this.#set('untried');
  }

  #set(reach: Reach): void {
    if (this.#reach === reach) return;
    this.#reach = reach;
    for (const listener of this.#listeners) listener();
  }
}

export const connection = new Connection();
