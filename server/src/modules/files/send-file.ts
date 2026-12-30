// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import type { FastifyReply } from 'fastify';
import type { FileStorage } from '../../common/file-storage.ts';
import type { StoredFile } from './files.repository.ts';

/** No phone or network on the way may keep a copy. */
export async function sendFile(reply: FastifyReply, storage: FileStorage, { key, type }: StoredFile): Promise<FastifyReply> {
  return reply.type(type).header('cache-control', 'private, no-store').send(await storage.read(key));
}
