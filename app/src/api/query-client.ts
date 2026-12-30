// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import { focusManager, QueryClient } from '@tanstack/react-query';
import { AppState } from 'react-native';

/** What the server said, while the app is open. */
export const queryClient = new QueryClient({
  defaultOptions: {
    // A refusal will not change on a retry, and a lost connection is watched for elsewhere.
    queries: { retry: false },
  },
});

// What is on screen may be hours old when someone comes back to the app, so it loads again.
AppState.addEventListener('change', (state) => focusManager.setFocused(state === 'active'));
