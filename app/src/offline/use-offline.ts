// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import { useSyncExternalStore } from 'react';
import type { Change } from './changes';
import { connection } from './connection';
import { outbox } from './outbox';

export const useIsOnline = (): boolean => useSyncExternalStore(connection.subscribe, connection.isOnline);

/** Changes made on this phone that the server has not saved. */
export const useUnsent = (): readonly Change[] => useSyncExternalStore(outbox.subscribe, outbox.getAll);
