// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import * as SecureStore from 'expo-secure-store';
import { ApiError, request, type RequestOptions } from '@/api/client';
import type { Session, SignedIn } from '@/api/types';
import { saved } from '@/offline/saved';

const TOKEN_KEY = 'refreshToken';
const SESSION_KEY = 'session';

export type SessionState = { status: 'loading' } | { status: 'signedOut' } | { status: 'signedIn'; session: Session };

/**
 * Holds the signed-in session. The refresh token lives in the phone's secure storage;
 * the short-lived access token stays in memory only.
 */
class SessionStore {
  #state: SessionState = { status: 'loading' };
  /** Whether this person signed in since the app opened, rather than being remembered. */
  signedInNow = false;
  #accessToken: string | null = null;
  #refreshing: Promise<string> | null = null;
  readonly #listeners = new Set<() => void>();

  readonly subscribe = (listener: () => void): (() => void) => {
    this.#listeners.add(listener);
    return () => this.#listeners.delete(listener);
  };

  readonly getState = (): SessionState => this.#state;

  /** Restores the last session. Without internet, the person stays signed in. */
  async restore(): Promise<void> {
    const [token, saved] = await Promise.all([
      SecureStore.getItemAsync(TOKEN_KEY),
      SecureStore.getItemAsync(SESSION_KEY),
    ]);
    if (!token || !saved) {
      this.#set({ status: 'signedOut' });
      return;
    }
    this.#set({ status: 'signedIn', session: JSON.parse(saved) as Session });
    // Picks up role changes. A refusal signs out; a network failure changes nothing.
    await this.#refresh().catch(() => {});
  }

  async signIn({ session, tokens }: SignedIn): Promise<void> {
    await this.#save({ session, tokens });
    this.signedInNow = true;
    this.#set({ status: 'signedIn', session });
  }

  /** Accepts the versions this person was shown, which opens the rest of the app. */
  async acceptTerms(documentIds: string[]): Promise<void> {
    const body = { documentIds };
    const { session } = await this.call<{ session: Session }>('/v1/legal/accept', { method: 'POST', body });
    await SecureStore.setItemAsync(SESSION_KEY, JSON.stringify(session));
    this.#set({ status: 'signedIn', session });
  }

  async signOut(): Promise<void> {
    // The phone forgets the session even if the server cannot be told.
    await this.call('/v1/auth/logout', { method: 'POST' }).catch(() => {});
    await this.#forget();
  }

  /** A request as the signed-in person. */
  call<T>(path: string, options: Omit<RequestOptions, 'accessToken'> = {}): Promise<T> {
    return this.withAccess((accessToken) => request<T>(path, { ...options, accessToken }));
  }

  /** Runs `send` with the access token, renewing it when it has run out. */
  async withAccess<T>(send: (accessToken: string) => Promise<T>): Promise<T> {
    const accessToken = this.#accessToken ?? (await this.#refresh());
    try {
      return await send(accessToken);
    } catch (error) {
      if (!(error instanceof ApiError)) throw error;
      if (error.code === 'signed_out') return send(await this.#refresh());
      // A new version came out. The renewed session says so, and the app then asks for acceptance.
      if (error.code === 'terms_required') await this.#refresh().catch(() => {});
      throw error;
    }
  }

  // Shared by all callers: two refreshes at once would invalidate each other.
  #refresh(): Promise<string> {
    this.#refreshing ??= this.#renew().finally(() => {
      this.#refreshing = null;
    });
    return this.#refreshing;
  }

  async #renew(): Promise<string> {
    const refreshToken = await SecureStore.getItemAsync(TOKEN_KEY);
    if (!refreshToken) throw new ApiError('signed_out', 'Please sign in again.');
    try {
      const renewed = await request<SignedIn>('/v1/auth/refresh', { method: 'POST', body: { refreshToken } });
      await this.#save(renewed);
      this.#set({ status: 'signedIn', session: renewed.session });
      return renewed.tokens.accessToken;
    } catch (error) {
      if (error instanceof ApiError && error.code === 'signed_out') await this.#forget();
      throw error;
    }
  }

  async #save({ session, tokens }: SignedIn): Promise<void> {
    this.#accessToken = tokens.accessToken;
    await SecureStore.setItemAsync(TOKEN_KEY, tokens.refreshToken);
    await SecureStore.setItemAsync(SESSION_KEY, JSON.stringify(session));
  }

  async #forget(): Promise<void> {
    this.#accessToken = null;
    this.signedInNow = false;
    saved.deleteAll();
    await Promise.all([SecureStore.deleteItemAsync(TOKEN_KEY), SecureStore.deleteItemAsync(SESSION_KEY)]);
    this.#set({ status: 'signedOut' });
  }

  #set(state: SessionState): void {
    this.#state = state;
    for (const listener of this.#listeners) listener();
  }
}

export const sessionStore = new SessionStore();
