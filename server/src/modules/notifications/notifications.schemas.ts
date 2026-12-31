// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import { z } from 'zod';

/** Null once the person has turned notifications off on this phone. */
export const pushTokenBody = z.object({
  token: z.string().max(200).regex(/^Expo(nent)?PushToken\[[^\]]+\]$/).nullable(),
});
