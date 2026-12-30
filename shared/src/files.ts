// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

/** What a file about a patient can be. */
export type FileKind = 'photo' | 'scan' | 'report' | 'old_record';

export const FILE_KINDS: Readonly<Record<FileKind, string>> = {
  photo: 'Photo',
  scan: 'Scan or X-ray',
  report: 'Test report',
  old_record: 'Older record',
};

export type FileType = 'image/jpeg' | 'image/png' | 'application/pdf';

export const MAX_FILE_MB = 15;
export const MAX_LOGO_MB = 2;
