// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import Constants from 'expo-constants';
import { type File, UploadType } from 'expo-file-system';
import { fetch as streamingFetch } from 'expo/fetch';
import { connection } from '@/offline/connection';

/** In development the server runs on the same machine that serves the app's code. */
function serverUrl(): string {
  if (process.env.EXPO_PUBLIC_API_URL) return process.env.EXPO_PUBLIC_API_URL;
  const host = Constants.expoConfig?.hostUri?.split(':')[0];
  if (__DEV__ && host) return `http://${host}:4100`;
  throw new Error('EXPO_PUBLIC_API_URL must be set for release builds.');
}

/** Reading gives up sooner, because the phone has a saved copy to show. Files take their time. */
const TIMEOUT_MS = { GET: 8_000, POST: 15_000, file: 120_000 };

/** What a proxy or a restarting server says when nothing behind it can answer. */
const UNREACHABLE = new Set([502, 503, 504]);

export const OFFLINE_MESSAGE = 'Cannot reach the clinic. Check your internet, or try again in a minute.';

export class ApiError extends Error {
  readonly code: string;
  readonly retryAfterSeconds: number | null;

  constructor(code: string, message: string, retryAfterSeconds: number | null = null) {
    super(message);
    this.code = code;
    this.retryAfterSeconds = retryAfterSeconds;
  }
}

export const isOffline = (error: unknown) => error instanceof ApiError && error.code === 'offline';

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

interface Reply {
  status: number;
  /** What was asked for, or the server's reason for refusing. */
  body: any;
}

/** One exchange with the clinic's server. Every failure becomes an ApiError with a readable message. */
async function exchange(timeoutMs: number, send: (signal: AbortSignal) => Promise<Reply>): Promise<any> {
  const abort = new AbortController();
  const timer = setTimeout(() => abort.abort(), timeoutMs);
  let reply: Reply;
  try {
    reply = await send(abort.signal);
    if (UNREACHABLE.has(reply.status)) throw new Error('Unreachable');
  } catch {
    connection.failed();
    throw new ApiError('offline', OFFLINE_MESSAGE);
  } finally {
    clearTimeout(timer);
  }
  connection.answered();
  if (reply.status < 200 || reply.status > 299) {
    const { code = 'internal', message = 'Something went wrong.', retryAfterSeconds = null } = reply.body?.error ?? {};
    throw new ApiError(code, message, retryAfterSeconds);
  }
  return reply.body;
}

const authorization = (accessToken?: string): Record<string, string> =>
  accessToken ? { Authorization: `Bearer ${accessToken}` } : {};

export function request<T>(path: string, { method = 'GET', body, accessToken }: RequestOptions = {}): Promise<T> {
  return exchange(TIMEOUT_MS[method], async (signal) => {
    const response = await fetch(serverUrl() + path, {
      method,
      signal,
      headers: { ...(body !== undefined && { 'Content-Type': 'application/json' }), ...authorization(accessToken) },
      ...(body !== undefined && { body: JSON.stringify(body) }),
    });
    return { status: response.status, body: await response.json() };
  });
}

/** Sends a file from the phone, with a few details about it. */
export function sendFile(path: string, file: File, fields: Record<string, string>, accessToken: string): Promise<void> {
  return exchange(TIMEOUT_MS.file, async (signal) => {
    const reply = await file.upload(serverUrl() + path, {
      uploadType: UploadType.MULTIPART,
      sessionType: 'foreground',
      parameters: fields,
      headers: authorization(accessToken),
      signal,
    });
    return { status: reply.status, body: JSON.parse(reply.body) };
  });
}

/** Fetches a file's contents and type. */
export function fetchFile(path: string, accessToken?: string): Promise<{ bytes: Uint8Array; type: string }> {
  return exchange(TIMEOUT_MS.file, async (signal) => {
    const response = await streamingFetch(serverUrl() + path, { signal, headers: authorization(accessToken) });
    if (!response.ok) return { status: response.status, body: await response.json() };
    const type = response.headers.get('content-type') ?? '';
    return { status: response.status, body: { bytes: await response.bytes(), type } };
  });
}

let checking: Promise<void> | null = null;

/** Finds out whether the clinic can be reached again. */
export function checkConnection(): Promise<void> {
  checking ??= request('/v1/clinic')
    .then(() => {}, () => {})
    .finally(() => {
      checking = null;
    });
  return checking;
}

/** How long a server that was resting may take to wake, with some room to spare. */
const WAKE_MS = 90_000;
const PAUSE_MS = 2_000;

/** Waits until the clinic answers. Returns at once when it just did. */
async function reachClinic(): Promise<void> {
  const deadline = Date.now() + WAKE_MS;
  while (connection.reach() !== 'online') {
    await checkConnection();
    const reach = connection.reach();
    if (reach === 'online') return;
    if (reach === 'noInternet' || Date.now() > deadline) throw new ApiError('offline', OFFLINE_MESSAGE);
    await new Promise((resolve) => setTimeout(resolve, PAUSE_MS));
  }
}

/** For the first pages, where nothing works without the clinic. The request itself is sent only once. */
export async function requestWhenReached<T>(path: string, options?: RequestOptions): Promise<T> {
  await reachClinic();
  return request<T>(path, options);
}
