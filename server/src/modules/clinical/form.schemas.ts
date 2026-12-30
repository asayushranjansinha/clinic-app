// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import { READINGS, type ReadingName } from '@clinic/shared';
import { z } from 'zod';

/** The questions of a form and their answers, as the app and the database keep them. */
const answer = z.union([z.string(), z.number(), z.boolean(), z.array(z.string())]);
export const answers = z.record(z.string(), answer);

const readingName = z.enum(Object.keys(READINGS) as [ReadingName, ...ReadingName[]]);
const fieldBase = z.object({ key: z.string(), label: z.string() });
export const formField = z.discriminatedUnion('type', [
  fieldBase.extend({ type: z.literal('text'), long: z.boolean().optional() }),
  fieldBase.extend({
    type: z.literal('number'),
    unit: z.string().optional(),
    min: z.number().optional(),
    max: z.number().optional(),
  }),
  fieldBase.extend({ type: z.literal('yes_no') }),
  fieldBase.extend({ type: z.literal('choice'), options: z.array(z.string()) }),
  fieldBase.extend({ type: z.literal('choices'), options: z.array(z.string()) }),
  fieldBase.extend({ type: z.literal('date') }),
  fieldBase.extend({ type: z.literal('reading'), reading: readingName }),
]);
