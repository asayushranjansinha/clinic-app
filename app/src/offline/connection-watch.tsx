// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import { addNetworkStateListener, getNetworkStateAsync, type NetworkState } from 'expo-network';
import { useEffect } from 'react';
import { AppState } from 'react-native';
import { checkConnection } from '@/api/client';
import { connection } from './connection';

const CHECK_MS = 5_000;

/** Notices lost internet, and keeps trying a clinic that does not answer until it does. */
export function ConnectionWatch() {
  useEffect(() => {
    const check = () => {
      if (AppState.currentState === 'active' && !connection.isOnline()) void checkConnection();
    };
    const hear = ({ isConnected }: NetworkState) => {
      connection.setInternet(isConnected !== false);
      check();
    };
    // The listener only hears of changes. Without an answer here, the checks find out by themselves.
    getNetworkStateAsync().then(hear, () => {});
    const checking = setInterval(check, CHECK_MS);
    const app = AppState.addEventListener('change', (state) => {
      if (state === 'background') connection.doubt();
      else check();
    });
    const network = addNetworkStateListener(hear);
    return () => {
      clearInterval(checking);
      app.remove();
      network.remove();
    };
  }, []);

  return null;
}
