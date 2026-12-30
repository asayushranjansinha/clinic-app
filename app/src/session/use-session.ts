// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import { can, type Permission } from '@clinic/shared';
import { useSyncExternalStore } from 'react';
import type { Session } from '@/api/types';
import { type SessionState, sessionStore } from './session-store';

export function useSessionState(): SessionState {
  return useSyncExternalStore(sessionStore.subscribe, sessionStore.getState);
}

/** Whether someone is signed in and has accepted the current terms. */
export function useIsActive(): boolean {
  const session = useSession();
  return session !== null && !session.termsPending;
}

/**
 * Checks what the signed-in person may see. A doctor who signs in on the patient side
 * is only a patient there, whatever their roles.
 */
export function usePermissions(): (permission: Permission) => boolean {
  const session = useSession();
  return (permission) =>
    session !== null && !session.termsPending && session.audience === 'staff' && can(session.user, permission);
}

/** Whether the signed-in person is on the patient side and has accepted the current terms. */
export function useIsPatient(): boolean {
  const session = useSession();
  return session !== null && !session.termsPending && session.audience === 'patient';
}

/** The signed-in session, or null for the moment between signing out and leaving the screen. */
export function useSession(): Session | null {
  const state = useSessionState();
  return state.status === 'signedIn' ? state.session : null;
}
