// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import { useSyncExternalStore } from 'react';
import type { Session } from '@/api/types';
import { type SessionState, sessionStore } from './session-store';

export function useSessionState(): SessionState {
  return useSyncExternalStore(sessionStore.subscribe, sessionStore.getState);
}

/** The signed-in session, or null for the moment between signing out and leaving the screen. */
export function useSession(): Session | null {
  const state = useSessionState();
  return state.status === 'signedIn' ? state.session : null;
}
