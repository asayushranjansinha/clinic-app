// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import { getRandomValues } from 'expo-crypto';

// Hermes has no Web Crypto. Shared code needs only this one function from it.
if (!globalThis.crypto?.getRandomValues) {
  Object.defineProperty(globalThis, 'crypto', { value: { getRandomValues }, configurable: true });
}
