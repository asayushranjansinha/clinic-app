// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import {
  type Answer,
  type Answers,
  findReadingPart,
  type FormField,
  type Reading,
  readingTypesOf,
} from '@clinic/shared';
import type { Visit } from '@/api/types';

/** Notes while they are being written. Numbers stay as typed until they are saved. */
export interface VisitDraft {
  /** Every answer except numbers. */
  answers: Answers;
  /** What was typed for each number question, by its key. */
  numbers: Record<string, string>;
  /** What was typed for each reading, by its type. */
  readings: Record<string, string>;
  /** What was done for each treatment worked on, by its id. */
  work: Record<string, string>;
  patientSummary: string;
  notes: string;
  returnBy: string | null;
}

export function draftOf(visit: Visit | undefined): VisitDraft {
  if (!visit) {
    return { answers: {}, numbers: {}, readings: {}, work: {}, patientSummary: '', notes: '', returnBy: null };
  }
  const isNumber = ([, answer]: [string, Answer]) => typeof answer === 'number';
  const entries = Object.entries(visit.answers);
  return {
    answers: Object.fromEntries(entries.filter((entry) => !isNumber(entry))),
    numbers: Object.fromEntries(entries.filter(isNumber).map(([key, answer]) => [key, String(answer)])),
    readings: Object.fromEntries(visit.readings.map(({ type, value }) => [type, String(value)])),
    work: Object.fromEntries(visit.work.map(({ treatmentId, workDone }) => [treatmentId, workDone ?? ''])),
    patientSummary: visit.patientSummary ?? '',
    notes: visit.notes ?? '',
    returnBy: visit.returnBy,
  };
}

/** Reads a typed number within limits. Null when it is not one. */
export function readNumber(text: string, min = -Infinity, max = Infinity): number | null {
  const plain = text.trim().replace(',', '.');
  if (!/^\d+(\.\d{1,2})?$/.test(plain)) return null;
  const value = Number(plain);
  return value >= min && value <= max ? value : null;
}

export function isReadingWrong(type: string, text: string): boolean {
  const part = findReadingPart(type);
  return text.trim() !== '' && (!part || readNumber(text, part.min, part.max) === null);
}

/** The part of a saved visit that comes from the draft, or null while a number is wrong. */
export function contentOf(draft: VisitDraft, fields: readonly FormField[]) {
  const answers: Answers = {};
  for (const [key, answer] of Object.entries(draft.answers)) {
    const value = typeof answer === 'string' ? answer.trim() : answer;
    if (value !== '' && !(Array.isArray(value) && value.length === 0)) answers[key] = value;
  }
  for (const field of fields) {
    const text = draft.numbers[field.key]?.trim();
    if (field.type !== 'number' || !text) continue;
    const value = readNumber(text, field.min, field.max);
    if (value === null) return null;
    answers[field.key] = value;
  }
  const readings: Reading[] = [];
  for (const type of readingTypesOf(fields)) {
    const text = draft.readings[type] ?? '';
    if (isReadingWrong(type, text)) return null;
    if (text.trim()) readings.push({ type, value: readNumber(text)! });
  }
  return {
    answers,
    readings,
    work: Object.entries(draft.work).map(([treatmentId, workDone]) => ({ treatmentId, workDone: workDone.trim() || null })),
    patientSummary: draft.patientSummary.trim() || null,
    notes: draft.notes.trim() || null,
    returnBy: draft.returnBy,
  };
}
