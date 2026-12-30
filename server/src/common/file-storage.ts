// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import { randomUUID } from 'node:crypto';
import { mkdir, open, rename, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { Readable } from 'node:stream';

/** Keeps uploaded files in a private folder of this server, under names that say nothing about them. */
export class FileStorage {
  readonly #folder: string;

  constructor(folder: string) {
    this.#folder = folder;
  }

  /** Returns the key to read the file with. A file is there completely, or not at all. */
  async write(bytes: Buffer): Promise<string> {
    const key = randomUUID();
    const unfinished = join(this.#folder, `${key}.part`);
    await mkdir(this.#folder, { recursive: true, mode: 0o700 });
    try {
      await writeFile(unfinished, bytes, { flag: 'wx', mode: 0o600, flush: true });
      await rename(unfinished, join(this.#folder, key));
    } catch (error) {
      await rm(unfinished, { force: true });
      throw error;
    }
    return key;
  }

  async read(key: string): Promise<Readable> {
    const file = await open(join(this.#folder, key));
    return file.createReadStream();
  }

  async delete(key: string): Promise<void> {
    await rm(join(this.#folder, key), { force: true });
  }
}
