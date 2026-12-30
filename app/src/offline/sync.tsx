// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import { useQueryClient } from '@tanstack/react-query';
import { addNetworkStateListener } from 'expo-network';
import { useEffect } from 'react';
import { AppState } from 'react-native';
import { checkConnection } from '@/api/client';
import { connection } from './connection';
import { outbox } from './outbox';
import { preload } from './preload';

const CHECK_MS = 10_000;
const PRELOAD_MS = 10 * 60 * 1000;

/** Works in the background while someone is signed in: notices lost internet, sends what waited and keeps copies. */
export function Sync() {
  const client = useQueryClient();

  useEffect(() => {
    /** Sends what waited, then shows what the server made of it. */
    const catchUp = async () => {
      if (outbox.waiting().length > 0) await outbox.send();
      await client.invalidateQueries();
      void preload();
    };
    const check = () => {
      if (AppState.currentState !== 'active') return;
      if (!connection.isOnline()) void checkConnection();
      else if (outbox.waiting().length > 0) void catchUp();
    };

    void catchUp();
    const checking = setInterval(check, CHECK_MS);
    const preloading = setInterval(() => void preload(), PRELOAD_MS);
    const app = AppState.addEventListener('change', check);
    const network = addNetworkStateListener(({ isConnected }) => {
      if (isConnected === false) connection.set(false);
      else check();
    });
    const stopListening = connection.subscribe(() => {
      if (connection.isOnline()) void catchUp();
    });
    return () => {
      clearInterval(checking);
      clearInterval(preloading);
      app.remove();
      network.remove();
      stopListening();
    };
  }, [client]);

  return null;
}
