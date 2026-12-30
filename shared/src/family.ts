// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

/** Who a patient is to the person who signs in, by what is stored. */
export const RELATIONS = {
  self: 'Me',
  child: 'My child',
  parent: 'My parent',
  partner: 'My husband or wife',
  other: 'Someone else',
} as const;

export type Relation = keyof typeof RELATIONS;
