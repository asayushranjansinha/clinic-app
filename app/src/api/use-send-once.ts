// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import { uuidv7 } from '@clinic/shared';
import { useRef } from 'react';
import { sessionStore } from '@/session/session-store';

/**
 * Sends changes to one address. The request id is kept until the server answers, so
 * tapping Save again after a timeout cannot save twice.
 */
export function useSendOnce(path: string) {
  const pending = useRef<{ id: string; input: string } | null>(null);
  return async <Result>(type: string, input: object): Promise<Result> => {
    const fingerprint = JSON.stringify(input);
    if (pending.current?.input !== fingerprint) pending.current = { id: uuidv7(), input: fingerprint };
    const body = { id: pending.current.id, type, input };
    const reply = await sessionStore.call<{ result: Result }>(path, { method: 'POST', body });
    pending.current = null;
    return reply.result;
  };
}
