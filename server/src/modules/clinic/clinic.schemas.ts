// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import { z } from 'zod';

export const clinicSchema = z.object({
  name: z.string(),
  phone: z.string(),
  address: z.string(),
  specialties: z.array(z.string()),
});

export type Clinic = z.infer<typeof clinicSchema>;
