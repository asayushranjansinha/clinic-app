// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

/** Counts failures per key in memory. One server process per clinic makes this enough. */
export class FailedAttempts {
  readonly #limit: number;
  readonly #windowMs: number;
  readonly #failures = new Map<string, number[]>();

  constructor(limit: number, windowMinutes: number) {
    this.#limit = limit;
    this.#windowMs = windowMinutes * 60_000;
  }

  isBlocked(key: string): boolean {
    return this.#recent(key).length >= this.#limit;
  }

  record(key: string): void {
    const recent = this.#recent(key);
    recent.push(Date.now());
    this.#failures.set(key, recent);
  }

  clear(key: string): void {
    this.#failures.delete(key);
  }

  #recent(key: string): number[] {
    const since = Date.now() - this.#windowMs;
    const recent = (this.#failures.get(key) ?? []).filter((at) => at > since);
    if (recent.length === 0) this.#failures.delete(key);
    return recent;
  }
}
