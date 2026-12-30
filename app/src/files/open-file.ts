// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import type { FileType } from '@clinic/shared';
import { Image } from 'react-native';
import { fetchFile } from '@/api/client';
import { sessionStore } from '@/session/session-store';
import { temporaryFile } from './temporary';

const EXTENSIONS: Readonly<Record<FileType, string>> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'application/pdf': 'pdf',
};

export interface OpenFile {
  uri: string;
  /** Height for each unit of width. Null for documents, which scroll. */
  ratio: number | null;
}

/** Brings a file to the phone from its address on the server. */
export async function openFile(path: string, id: string, type: FileType): Promise<OpenFile> {
  const file = temporaryFile(`${id}.${EXTENSIONS[type]}`);
  if (!file.exists) {
    const { bytes } = await sessionStore.withAccess((token) => fetchFile(path, token));
    await file.write(bytes);
  }
  if (type === 'application/pdf') return { uri: file.uri, ratio: null };
  const { width, height } = await Image.getSize(file.uri);
  return { uri: file.uri, ratio: height / width };
}
