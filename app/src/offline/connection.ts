// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

/** Whether the clinic's server could be reached the last time the app tried. */
class Connection {
  #online = true;
  readonly #listeners = new Set<() => void>();

  readonly subscribe = (listener: () => void): (() => void) => {
    this.#listeners.add(listener);
    return () => this.#listeners.delete(listener);
  };

  readonly isOnline = (): boolean => this.#online;

  set(online: boolean): void {
    if (this.#online === online) return;
    this.#online = online;
    for (const listener of this.#listeners) listener();
  }
}

export const connection = new Connection();
