// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

// Brings a clinic's old patient list in from Excel. Without --save it only says what it would do.
import { resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { readSheet } from 'read-excel-file/node';
import { createPool } from '../src/db/pool.ts';
import { importPatients, planImport } from '../src/modules/patients/import/patient-import.ts';
import { type PatientSheet, readPatientSheet } from '../src/modules/patients/import/patient-sheet.ts';

const { values, positionals } = parseArgs({ options: { save: { type: 'boolean', default: false } }, allowPositionals: true });
const [file] = positionals;
const { DATABASE_URL, INIT_CWD = '.' } = process.env;
if (!DATABASE_URL) throw new Error('DATABASE_URL is missing. See server/.env.');
if (!file) throw new Error('Name the Excel file: npm run import-patients -w server -- /path/to/patients.xlsx');

// npm runs this from the server folder, but a path is meant from where the person is.
const { patients, problems, ignored } = await readFile(resolve(INIT_CWD, file));
const pool = createPool(DATABASE_URL);
try {
  const { fresh, known } = values.save ? await importPatients(pool, patients) : await planImport(pool, patients);
  if (ignored.length > 0) console.log(`Columns not used: ${ignored.join(', ')}`);
  for (const { row, message } of problems) console.log(`Row ${row} left out: ${message}`);
  if (known.length > 0) console.log(`Already there, not added again (by row): ${known.map(({ row }) => row).join(', ')}`);
  console.log(values.save ? `Added ${fresh.length} patients.` : `Would add ${fresh.length} patients. Run again with --save to add them.`);
  if (problems.length > 0) console.log('Correct the rows left out and run it again. Nobody is added twice.');
} finally {
  await pool.end();
}

/** A wrong file is the person's to correct, so they get one line and not the inside of the program. */
async function readFile(path: string): Promise<PatientSheet> {
  try {
    return readPatientSheet(await readSheet(path), new Date().getFullYear());
  } catch (error) {
    console.error(`Could not read ${path}: ${error instanceof Error ? error.message : String(error)}`);
    process.exit(1);
  }
}
