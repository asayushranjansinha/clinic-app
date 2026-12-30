// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import Constants from 'expo-constants';

/** In development the server runs on the same machine that serves the app's code. */
function serverUrl(): string {
  if (process.env.EXPO_PUBLIC_API_URL) return process.env.EXPO_PUBLIC_API_URL;
  const host = Constants.expoConfig?.hostUri?.split(':')[0];
  if (__DEV__ && host) return `http://${host}:4100`;
  throw new Error('EXPO_PUBLIC_API_URL must be set for release builds.');
}

const TIMEOUT_MS = 15_000;

export class ApiError extends Error {
  readonly code: string;
  readonly retryAfterSeconds: number | null;

  constructor(code: string, message: string, retryAfterSeconds: number | null = null) {
    super(message);
    this.code = code;
    this.retryAfterSeconds = retryAfterSeconds;
  }
}

/** Whether the server refused because something changed in the meantime. */
export const isConflict = (error: unknown) => error instanceof ApiError && error.code === 'conflict';

export function messageOf(error: unknown): string {
  return error instanceof ApiError ? error.message : 'Something went wrong. Please try again.';
}

export interface RequestOptions {
  method?: 'GET' | 'POST';
  body?: unknown;
  accessToken?: string;
}

/** One call to the clinic's server. Every failure becomes an ApiError with a readable message. */
export async function request<T>(path: string, { method = 'GET', body, accessToken }: RequestOptions = {}): Promise<T> {
  const abort = new AbortController();
  const timer = setTimeout(() => abort.abort(), TIMEOUT_MS);
  let response: Response;
  let payload: any;
  try {
    response = await fetch(serverUrl() + path, {
      method,
      signal: abort.signal,
      headers: {
        ...(body !== undefined && { 'Content-Type': 'application/json' }),
        ...(accessToken && { Authorization: `Bearer ${accessToken}` }),
      },
      ...(body !== undefined && { body: JSON.stringify(body) }),
    });
    payload = await response.json();
  } catch {
    throw new ApiError('offline', 'Cannot reach the clinic. Check your internet and try again.');
  } finally {
    clearTimeout(timer);
  }
  if (!response.ok) {
    const { code = 'internal', message = 'Something went wrong.', retryAfterSeconds = null } = payload?.error ?? {};
    throw new ApiError(code, message, retryAfterSeconds);
  }
  return payload as T;
}
