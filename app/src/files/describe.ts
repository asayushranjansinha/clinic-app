// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import { FILE_KINDS, type FileKind } from '@clinic/shared';
import { FileText, Image, ScanLine, type LucideIcon } from 'lucide-react-native';
import type { PatientFile } from '@/api/types';

export const KIND_ICONS: Readonly<Record<FileKind, LucideIcon>> = {
  photo: Image,
  scan: ScanLine,
  report: FileText,
  old_record: FileText,
};

export const nameFile = ({ title, kind }: Pick<PatientFile, 'title' | 'kind'>) => title ?? FILE_KINDS[kind];
