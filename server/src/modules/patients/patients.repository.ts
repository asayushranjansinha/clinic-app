// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import type { Queryable } from '../../db/pool.ts';
import type { Patient, PatientDetails } from './patients.schemas.ts';

const COLUMNS = `id, full_name AS "fullName", phone, birth_year AS "birthYear", gender, allergies,
  whatsapp_ok AS "whatsappOk", archived_at IS NOT NULL AS archived, version`;

export async function findNewest(db: Queryable, limit: number): Promise<Patient[]> {
  const { rows } = await db.query<Patient>(
    `SELECT ${COLUMNS} FROM patients WHERE archived_at IS NULL ORDER BY created_at DESC, id DESC LIMIT $1`,
    [limit],
  );
  return rows;
}

/** Finds part of a name or a near spelling. Exact parts come first and archived patients last. */
export async function findByName(db: Queryable, name: string, limit: number): Promise<Patient[]> {
  const { rows } = await db.query<Patient>(
    `SELECT ${COLUMNS} FROM patients
     WHERE full_name ILIKE $2 OR $1 <% full_name
     ORDER BY archived_at IS NOT NULL, full_name ILIKE $2 DESC, word_similarity($1, full_name) DESC, full_name
     LIMIT $3`,
    [name, `%${escapeLike(name)}%`, limit],
  );
  return rows;
}

export async function findByPhonePart(db: Queryable, digits: string, limit: number): Promise<Patient[]> {
  const { rows } = await db.query<Patient>(
    `SELECT ${COLUMNS} FROM patients WHERE phone LIKE $1 ORDER BY archived_at IS NOT NULL, full_name LIMIT $2`,
    [`%${escapeLike(digits)}%`, limit],
  );
  return rows;
}

export async function findPatient(db: Queryable, id: string): Promise<Patient | null> {
  const { rows } = await db.query<Patient>(`SELECT ${COLUMNS} FROM patients WHERE id = $1`, [id]);
  return rows[0] ?? null;
}

export async function findSameNumber(db: Queryable, { id, phone }: Patient): Promise<Patient[]> {
  if (!phone) return [];
  const { rows } = await db.query<Patient>(
    `SELECT ${COLUMNS} FROM patients WHERE phone = $1 AND id <> $2 AND archived_at IS NULL ORDER BY full_name`,
    [phone, id],
  );
  return rows;
}

/** What tells one patient from another, for everyone the clinic has ever had. */
export async function listIdentities(db: Queryable): Promise<Pick<Patient, 'fullName' | 'phone' | 'birthYear'>[]> {
  const { rows } = await db.query<Pick<Patient, 'fullName' | 'phone' | 'birthYear'>>(
    'SELECT full_name AS "fullName", phone, birth_year AS "birthYear" FROM patients',
  );
  return rows;
}

export async function lockPatient(tx: Queryable, id: string): Promise<Patient | null> {
  const { rows } = await tx.query<Patient>(`SELECT ${COLUMNS} FROM patients WHERE id = $1 FOR UPDATE`, [id]);
  return rows[0] ?? null;
}

export async function insertPatient(
  tx: Queryable,
  { id, details, createdBy }: { id: string; details: PatientDetails; createdBy: string | null },
): Promise<Patient> {
  const { rows } = await tx.query<Patient>(
    `INSERT INTO patients (id, full_name, phone, birth_year, gender, allergies, whatsapp_ok, created_by)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8) RETURNING ${COLUMNS}`,
    [id, ...valuesOf(details), createdBy],
  );
  return rows[0]!;
}

export async function updatePatient(
  tx: Queryable,
  id: string,
  { details, archived }: { details: PatientDetails; archived: boolean },
): Promise<Patient> {
  const { rows } = await tx.query<Patient>(
    `UPDATE patients SET full_name = $2, phone = $3, birth_year = $4, gender = $5, allergies = $6, whatsapp_ok = $7,
            archived_at = CASE WHEN $8 THEN coalesce(archived_at, now()) END,
            version = version + 1, updated_at = now()
     WHERE id = $1 RETURNING ${COLUMNS}`,
    [id, ...valuesOf(details), archived],
  );
  return rows[0]!;
}

function valuesOf(details: PatientDetails): unknown[] {
  const { fullName, phone, birthYear, gender, allergies, whatsappOk } = details;
  return [fullName, phone, birthYear, gender, allergies, whatsappOk];
}

/** Makes % and _ in what someone typed match only themselves. */
function escapeLike(text: string): string {
  return text.replace(/[\\%_]/g, '\\$&');
}
