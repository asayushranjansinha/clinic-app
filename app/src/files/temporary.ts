// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import { Directory, File, Paths } from 'expo-file-system';

const folder = new Directory(Paths.cache, 'temporary');

/** A place for a file that is only being looked at or shared. It is gone at the next start at the latest. */
export function temporaryFile(name: string): File {
  if (!folder.exists) folder.create({ intermediates: true });
  return new File(folder, name);
}

/** How another app on an Android phone is shown a file that only this app can open by itself. */
export const contentAddress = (uri: string): string => new File(uri).contentUri;

export function forgetTemporaryFiles(): void {
  if (folder.exists) folder.delete();
}
