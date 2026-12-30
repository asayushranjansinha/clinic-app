// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import { AppError } from '../../common/errors.ts';
import type { Pool } from '../../db/pool.ts';
import * as patients from './patients.repository.ts';
import type { Patient } from './patients.schemas.ts';

const PAGE = 50;

/** Finds patients by name or number. Without any text, lists the newest. */
export async function searchPatients(db: Pool, text: string): Promise<{ patients: Patient[]; more: boolean }> {
  // One more than a page, to learn whether there are others.
  const found = await find(db, text, PAGE + 1);
  return { patients: found.slice(0, PAGE), more: found.length > PAGE };
}

function find(db: Pool, text: string, limit: number): Promise<Patient[]> {
  if (!text) return patients.findNewest(db, limit);
  const isNumber = /^\+?[\d\s\-()]+$/.test(text);
  if (!isNumber) return patients.findByName(db, text, limit);
  // Numbers are stored as +91 and ten digits, however they were typed.
  const digits = text.replace(/\D/g, '');
  return patients.findByPhonePart(db, digits.length > 10 ? digits.slice(-10) : digits, limit);
}

export async function getPatient(db: Pool, id: string): Promise<{ patient: Patient; sameNumber: Patient[] }> {
  const patient = await patients.findPatient(db, id);
  if (!patient) throw new AppError('not_found', 'We could not find that patient.');
  return { patient, sameNumber: await patients.findSameNumber(db, patient) };
}
