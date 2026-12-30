// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import { READINGS, type ReadingName } from './readings.ts';

interface FieldBase {
  /** Names the answer. Never changes once a form has been used. */
  key: string;
  label: string;
}

/** The kinds of question a form can ask. A specialty that fits these needs no new code. */
export type FormField = FieldBase &
  (
    | { type: 'text'; long?: boolean | undefined }
    | { type: 'number'; unit?: string | undefined; min?: number | undefined; max?: number | undefined }
    | { type: 'yes_no' }
    | { type: 'choice'; options: string[] }
    | { type: 'choices'; options: string[] }
    | { type: 'date' }
    // Kept with the patient's health readings, not in the answers, so it can be compared over time.
    | { type: 'reading'; reading: ReadingName }
  );

export type Answer = string | number | boolean | string[];
export type Answers = Record<string, Answer>;

const DATE = /^\d{4}-\d\d-\d\d$/;
export const MAX_ANSWER_LENGTH = 2000;

/** An option that rules out all the others of its question. */
const NONE = 'None of these';

/** The options chosen after one is tapped. "None of these" and the rest never stand together. */
export function toggleOption(chosen: readonly string[], option: string): string[] {
  if (chosen.includes(option)) return chosen.filter((one) => one !== option);
  return option === NONE ? [NONE] : [...chosen.filter((one) => one !== NONE), option];
}

function accepts(field: FormField, answer: Answer): boolean {
  switch (field.type) {
    case 'text':
      return typeof answer === 'string' && answer.trim() !== '' && answer.length <= MAX_ANSWER_LENGTH;
    case 'number':
      return (
        typeof answer === 'number' &&
        Number.isFinite(answer) &&
        answer >= (field.min ?? -Infinity) &&
        answer <= (field.max ?? Infinity)
      );
    case 'yes_no':
      return typeof answer === 'boolean';
    case 'choice':
      return typeof answer === 'string' && field.options.includes(answer);
    case 'choices':
      return (
        Array.isArray(answer) &&
        answer.length > 0 &&
        new Set(answer).size === answer.length &&
        (answer.length === 1 || !answer.includes(NONE)) &&
        answer.every((option) => field.options.includes(option))
      );
    case 'date':
      return typeof answer === 'string' && DATE.test(answer) && !Number.isNaN(Date.parse(answer));
    case 'reading':
      return false;
  }
}

/** The first question whose answer does not fit it, or null. Every question may stay unanswered. */
export function findWrongAnswer(fields: readonly FormField[], answers: Answers): string | null {
  for (const [key, answer] of Object.entries(answers)) {
    const field = fields.find((candidate) => candidate.key === key);
    if (!field || !accepts(field, answer)) return field?.label ?? key;
  }
  return null;
}

/** The kinds of number a form asks for, such as "bp_upper" and "bp_lower". */
export function readingTypesOf(fields: readonly FormField[]): string[] {
  return fields.flatMap((field) =>
    field.type === 'reading' ? READINGS[field.reading].parts.map(({ type }) => type) : [],
  );
}
