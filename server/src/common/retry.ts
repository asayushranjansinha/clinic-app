// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

/** Minutes to wait after each failed try. After the last one it is given up. */
const RETRY_AFTER_MINUTES = [1, 5, 15, 30, 60];

/** How long to wait after this many tries, or undefined when it is time to stop. */
export const minutesBeforeRetry = (attempts: number): number | undefined => RETRY_AFTER_MINUTES[attempts - 1];
