// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import type { Relation } from '@clinic/shared';

/** Who a patient is to the person who signs in, as staff read it. */
export const RELATION_TO_CALLER: Record<Relation, string> = {
  self: 'Themselves',
  child: 'Their child',
  parent: 'Their parent',
  partner: 'Their husband or wife',
  other: 'Someone they look after',
};
