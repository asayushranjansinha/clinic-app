// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { readSheet } from 'read-excel-file/node';
import { importPatients, planImport } from '../src/modules/patients/import/patient-import.ts';
import { type Cell, readPatientSheet } from '../src/modules/patients/import/patient-sheet.ts';
import { createClinic, type TestClinic } from './clinic.ts';

let clinic: TestClinic;
before(async () => {
  clinic = await createClinic();
});
after(() => clinic.close());

const YEAR = 2027;
const read = (...rows: Cell[][]) => readPatientSheet(rows, YEAR);
const rowsOf = (found: { row: number }[]) => found.map(({ row }) => row);
const countPatients = async () => (await clinic.pool.query('SELECT count(*) AS count FROM patients')).rows[0].count;

test('a real Excel file is read, with the rows that need a person named', async () => {
  const file = fileURLToPath(new URL('files/old-patients.xlsx', import.meta.url));
  const { patients, problems, ignored } = readPatientSheet(await readSheet(file), YEAR);
  assert.deepEqual(patients[0], {
    row: 2,
    details: {
      fullName: 'Test Import One',
      phone: '+919822100001',
      birthYear: 1985,
      gender: 'female',
      allergies: ['Penicillin', 'Dust'],
      whatsappOk: true,
    },
  });
  assert.deepEqual(patients[1]!.details, {
    fullName: 'Test Import Two',
    phone: '+919822100002',
    birthYear: null,
    gender: 'male',
    allergies: [],
    whatsappOk: false,
  });
  assert.deepEqual(rowsOf(patients), [2, 3, 6, 7]);
  assert.deepEqual(problems, [{ row: 4, message: 'Enter a 10-digit Indian mobile number.' }]);
  assert.deepEqual(ignored, ['Sl No']);
});

test('a birth year comes from a date, a year or an age, and never from a guess', () => {
  const born = (heading: string, value: Cell) => read(['Name', heading], ['Asha', value]).patients[0]?.details.birthYear;
  assert.equal(born('DOB', new Date('1990-01-01T00:00:00Z')), 1990);
  assert.equal(born('Date of birth', '05/11/1984'), 1984);
  assert.equal(born('Date of birth', '1984-11-05'), 1984);
  assert.equal(born('Birth year', 1972), 1972);
  assert.equal(born('Age', null), null);
  for (const unclear of ['05/11/84', 'forty']) assert.equal(born('DOB', unclear), undefined);
  assert.equal(born('Age', 200), undefined);
});

test('a row says everything that is wrong with it at once', () => {
  const { patients, problems } = read(['Name', 'Sex', 'WhatsApp', 'Age'], ['', 'x', 'maybe', 'old']);
  assert.equal(patients.length, 0);
  assert.match(problems[0]!.message, /age.*gender.*WhatsApp.*name/i);
});

test('a sheet that cannot be understood is refused as a whole', () => {
  assert.throws(() => read(), /empty/);
  assert.throws(() => read(['Mobile'], ['9822100001']), /"Name"/);
  assert.throws(() => read(['Name', 'Phone', 'Mobile'], ['Asha', null, null]), /mean the same/);
});

test('everyone new is added once, however often the sheet is run', async () => {
  const { patients } = read(
    ['Name', 'Mobile', 'Birth year'],
    ['Ravi Das', '9822100011', 1960],
    ['ravi  das', '98221 00011', 1961],
    ['Ravi Das', '9822100011', 1992],
    ['Ravi Das', null, null],
  );
  const plan = await planImport(clinic.pool, patients);
  assert.deepEqual([rowsOf(plan.fresh), rowsOf(plan.known)], [[2, 4, 5], [3]]);
  assert.equal(await countPatients(), 0);

  await importPatients(clinic.pool, patients);
  assert.equal(await countPatients(), 3);
  // Two people starting it at the same moment must not double the list either.
  const again = await Promise.all([importPatients(clinic.pool, patients), importPatients(clinic.pool, patients)]);
  assert.deepEqual(again.map(({ fresh }) => fresh.length), [0, 0]);
  assert.equal(await countPatients(), 3);

  const { rows } = await clinic.pool.query("SELECT user_id FROM audit_log WHERE action = 'patient.imported'");
  assert.deepEqual(rows, [{ user_id: null }, { user_id: null }, { user_id: null }]);
});

test('nobody is added when one of them cannot be saved', async () => {
  const before = await countPatients();
  const { patients } = read(['Name'], ['Lila Sen'], ['Mohan Roy']);
  const broken = [patients[0]!, { row: 3, details: { ...patients[1]!.details, birthYear: 1500 } }];
  await assert.rejects(importPatients(clinic.pool, broken));
  assert.equal(await countPatients(), before);
});
