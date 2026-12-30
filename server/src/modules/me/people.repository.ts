// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import type { Queryable } from '../../db/pool.ts';
import type { NewPerson, Person } from './me.schemas.ts';

const COLUMNS = `id, version, full_name AS "fullName", relation, birth_year AS "birthYear", gender,
  whatsapp_ok AS "whatsappOk", access_confirmed_at IS NOT NULL AS confirmed`;

/** The person signing in first, then in the order they were added. */
export async function listPeople(db: Queryable, userId: string): Promise<Person[]> {
  const { rows } = await db.query<Person>(
    `SELECT ${COLUMNS} FROM patients WHERE user_id = $1 AND archived_at IS NULL ORDER BY relation <> 'self', created_at`,
    [userId],
  );
  return rows;
}

/** Finds a patient only among those of this login. Every patient route starts here. */
export async function findPerson(db: Queryable, userId: string, id: string): Promise<Person | null> {
  const { rows } = await db.query<Person>(
    `SELECT ${COLUMNS} FROM patients WHERE id = $2 AND user_id = $1 AND archived_at IS NULL`,
    [userId, id],
  );
  return rows[0] ?? null;
}

export async function insertPerson(
  tx: Queryable,
  { id, relation, details }: NewPerson,
  { userId, phone }: { userId: string; phone: string },
): Promise<void> {
  await tx.query(
    `INSERT INTO patients (id, user_id, relation, full_name, phone, birth_year, gender, whatsapp_ok, created_by)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $2)`,
    [id, userId, relation, details.fullName, phone, details.birthYear, details.gender, details.whatsappOk],
  );
}

export async function updatePerson(tx: Queryable, { id, relation, details }: NewPerson): Promise<void> {
  await tx.query(
    `UPDATE patients SET relation = $2, full_name = $3, birth_year = $4, gender = $5, whatsapp_ok = $6,
            version = version + 1, updated_at = now() WHERE id = $1`,
    [id, relation, details.fullName, details.birthYear, details.gender, details.whatsappOk],
  );
}

/** For someone the clinic never met, who leaves with their login. */
export async function forgetNumber(tx: Queryable, id: string): Promise<void> {
  await tx.query('UPDATE patients SET phone = NULL, whatsapp_ok = false WHERE id = $1', [id]);
}

/** The row stays, because the activity log points to it, but nothing in it says who this was. */
export async function closeLogin(tx: Queryable, userId: string): Promise<void> {
  await tx.query(
    `UPDATE users SET name = 'Deleted login', phone = NULL, active = false, version = version + 1, updated_at = now()
     WHERE id = $1`,
    [userId],
  );
}

/** The activity log names people, and a new login has no name yet. Staff keep the name the owner gave them. */
export async function nameLogin(tx: Queryable, userId: string, name: string): Promise<void> {
  await tx.query('UPDATE users SET name = $2 WHERE id = $1 AND NOT (is_owner OR is_doctor OR is_reception)', [userId, name]);
}
