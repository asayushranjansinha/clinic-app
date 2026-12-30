// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import { QueryClient } from '@tanstack/react-query';

/** What the server said, while the app is open. */
export const queryClient = new QueryClient({
  defaultOptions: {
    // A refusal will not change on a retry, and a lost connection is watched for elsewhere.
    queries: { retry: false },
  },
});
