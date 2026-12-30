// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import { useEffect, useState } from 'react';

/** The value once it has stopped changing, so typing does not send a request for every letter. */
export function useSettled<T>(value: T, waitMs = 250): T {
  const [settled, setSettled] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setSettled(value), waitMs);
    return () => clearTimeout(timer);
  }, [value, waitMs]);
  return settled;
}
