// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import { File } from 'expo-file-system';
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import { Platform } from 'react-native';
import type { PersonOnPaper } from '@clinic/shared';
import type { Patient } from '@/api/types';
import { temporaryFile } from '@/files/temporary';
import { describePerson } from '@/patients/describe';

/** A page ready for paper, with the name its PDF gets. */
export interface Paper {
  html: string;
  fileName: string;
}

/** The details of a patient that go on paper. */
export type PaperPatient = Pick<Patient, 'fullName' | 'phone' | 'birthYear' | 'gender' | 'allergies'>;

export const onPaper = (patient: PaperPatient): PersonOnPaper => ({
  fullName: patient.fullName,
  about: describePerson(patient),
  phone: patient.phone,
  allergies: patient.allergies,
});

/** A4, in points. Android takes its margins from the page itself, and iOS only from here. */
const SHEET = { width: 595, height: 842, margins: { top: 40, right: 40, bottom: 40, left: 40 } };

/** Opens the phone's print page. Closing that page without printing is not a failure. */
export async function printPaper({ html }: Paper): Promise<void> {
  try {
    await Print.printAsync({ html, ...SHEET });
  } catch (error) {
    if (!/did not complete|cancel/i.test(String(error))) throw error;
  }
}

/** Lets the person send the page as a PDF. No copy stays on the phone for long. */
export async function sharePaper({ html, fileName }: Paper): Promise<void> {
  const { uri } = await Print.printToFileAsync({ html, ...SHEET });
  const pdf = new File(uri);
  const named = temporaryFile(`${fileName.replace(/[^\p{L}\p{N}]+/gu, '-')}.pdf`);
  try {
    if (named.exists) named.delete();
    await pdf.move(named);
    await Sharing.shareAsync(named.uri, { mimeType: 'application/pdf', UTI: 'com.adobe.pdf' });
  } finally {
    // On Android the chosen app may still be reading it, so there it goes at the next start.
    if (Platform.OS !== 'android' && named.exists) named.delete();
  }
}
