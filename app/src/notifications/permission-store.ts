// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import { useSyncExternalStore } from 'react';
import { askPermission, canNotify, type PushPermission, readPermission, registerPhone } from './push';

/** What this phone allows, shared by every page that shows it. Null until it is known, and where there are none. */
class PermissionStore {
  #permission: PushPermission | null = null;
  /** What the clinic was last told, so that it hears only of changes. */
  #told: PushPermission | null = null;
  readonly #listeners = new Set<() => void>();

  readonly subscribe = (listener: () => void): (() => void) => {
    this.#listeners.add(listener);
    return () => this.#listeners.delete(listener);
  };

  readonly get = (): PushPermission | null => this.#permission;

  /** Looks again, as it can be changed in the phone's settings at any time. */
  async check(): Promise<void> {
    if (!canNotify) return;
    await this.#set(await readPermission());
  }

  async ask(): Promise<void> {
    await this.#set(await askPermission());
  }

  /** For the next sign-in, which the clinic knows nothing about yet. */
  forget(): void {
    this.#told = null;
  }

  async #set(permission: PushPermission): Promise<void> {
    this.#permission = permission;
    for (const listener of this.#listeners) listener();
    if (this.#told === permission) return;
    // Without internet, the next check tries again.
    await registerPhone(permission).then(
      () => (this.#told = permission),
      () => {},
    );
  }
}

export const permissionStore = new PermissionStore();

export const usePushPermission = () => useSyncExternalStore(permissionStore.subscribe, permissionStore.get);
