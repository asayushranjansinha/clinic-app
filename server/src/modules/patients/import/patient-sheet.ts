// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import { type PatientDetails, patientDetails } from '../patients.schemas.ts';

export type Cell = string | number | boolean | Date | null;
type Column = 'name' | 'phone' | 'birthYear' | 'birthDate' | 'age' | 'gender' | 'allergies' | 'whatsapp';

/** What clinics call their columns, in small letters. */
const HEADINGS: Record<Column, readonly string[]> = {
  name: ['name', 'full name', 'patient', 'patient name'],
  phone: ['phone', 'phone number', 'phone no', 'mobile', 'mobile number', 'mobile no', 'contact', 'contact number', 'contact no'],
  birthYear: ['birth year', 'year of birth'],
  birthDate: ['date of birth', 'birth date', 'dob'],
  age: ['age'],
  gender: ['gender', 'sex'],
  allergies: ['allergies', 'allergy'],
  whatsapp: ['whatsapp', 'whatsapp ok'],
};

const GENDERS: Record<string, PatientDetails['gender']> = {
  f: 'female',
  female: 'female',
  woman: 'female',
  m: 'male',
  male: 'male',
  man: 'male',
  o: 'other',
  other: 'other',
};
const YES = ['yes', 'y', 'true', '1'];
const NO = ['no', 'n', 'false', '0'];
/** How people write that there are none. */
const NOTHING = ['none', 'no', 'nil', 'na', 'n/a', '-'];

export interface SheetPatient {
  /** As Excel numbers it, so a person can find it. */
  row: number;
  details: PatientDetails;
}
export interface SheetProblem {
  row: number;
  message: string;
}
export interface PatientSheet {
  patients: SheetPatient[];
  problems: SheetProblem[];
  /** Headings that match nothing the app keeps. */
  ignored: string[];
}

/** Reads a clinic's list. The first row that is not empty holds the headings, in any order. */
export function readPatientSheet(rows: readonly (readonly Cell[])[], thisYear: number): PatientSheet {
  const start = rows.findIndex((row) => !isEmpty(row));
  if (start === -1) throw new Error('The sheet is empty.');
  const headings = rows[start]!.map(textOf);
  const columns = new Map<Column, number>();
  const ignored: string[] = [];
  headings.forEach((heading, index) => {
    const column = columnOf(heading);
    if (!column) {
      if (heading) ignored.push(heading);
      return;
    }
    if (columns.has(column)) throw new Error(`Two columns mean the same: "${headings[columns.get(column)!]}" and "${heading}".`);
    columns.set(column, index);
  });
  if (!columns.has('name')) throw new Error('No column is called "Name". The first row must hold the headings.');

  const sheet: PatientSheet = { patients: [], problems: [], ignored };
  rows.forEach((row, index) => {
    if (index <= start || isEmpty(row)) return;
    const cell = (column: Column): Cell => row[columns.get(column) ?? -1] ?? null;
    const problems: string[] = [];
    const read = <T>(value: T | undefined, problem: string): T | null => {
      if (value === undefined) problems.push(problem);
      return value ?? null;
    };
    const parsed = patientDetails.safeParse({
      fullName: textOf(cell('name')).replace(/\s+/g, ' '),
      phone: textOf(cell('phone')) || null,
      birthYear: read(birthYearOf(cell, thisYear), 'Check the age or date of birth.'),
      gender: read(genderOf(cell('gender')), 'Write the gender as female, male or other.'),
      allergies: allergiesOf(cell('allergies')),
      whatsappOk: read(yesOrNo(cell('whatsapp')), 'Write yes or no for WhatsApp.') ?? false,
    });
    if (!parsed.success) problems.push(...parsed.error.issues.map(({ message }) => message));
    if (parsed.success && problems.length === 0) sheet.patients.push({ row: index + 1, details: parsed.data });
    else sheet.problems.push({ row: index + 1, message: problems.join(' ') });
  });
  return sheet;
}

function columnOf(heading: string): Column | undefined {
  const plain = heading.toLowerCase().replace(/[^a-z]+/g, ' ').trim();
  return (Object.keys(HEADINGS) as Column[]).find((column) => HEADINGS[column].includes(plain));
}

const isEmpty = (row: readonly Cell[]) => row.every((cell) => textOf(cell) === '');
const textOf = (cell: Cell | undefined): string => (cell === null || cell === undefined ? '' : String(cell).trim());

// Each of these answers undefined for something it cannot read, and null for an empty cell.

/** The year itself is the surest. An age is only right for the year it was written in. */
function birthYearOf(cell: (column: Column) => Cell, thisYear: number): number | null | undefined {
  const year = textOf(cell('birthYear'));
  if (year) return wholeNumber(year);
  const date = cell('birthDate');
  if (date instanceof Date) return date.getUTCFullYear();
  if (textOf(date)) {
    const written = /^\d{1,2}[/.-]\d{1,2}[/.-](\d{4})$|^(\d{4})-\d{2}-\d{2}$/.exec(textOf(date));
    return written ? Number(written[1] ?? written[2]) : undefined;
  }
  const age = textOf(cell('age'));
  if (!age) return null;
  const years = wholeNumber(age);
  return years === undefined ? undefined : thisYear - years;
}

const wholeNumber = (text: string): number | undefined => (/^\d+$/.test(text) ? Number(text) : undefined);

function genderOf(cell: Cell): PatientDetails['gender'] | undefined {
  const text = textOf(cell).toLowerCase();
  return text ? GENDERS[text] : null;
}

function yesOrNo(cell: Cell): boolean | undefined {
  const text = textOf(cell).toLowerCase();
  if (!text || NO.includes(text)) return false;
  return YES.includes(text) ? true : undefined;
}

function allergiesOf(cell: Cell): string[] {
  const text = textOf(cell);
  if (NOTHING.includes(text.toLowerCase())) return [];
  return text.split(/[,;\n]/).map((part) => part.trim()).filter(Boolean);
}
