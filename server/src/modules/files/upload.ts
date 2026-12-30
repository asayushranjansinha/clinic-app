// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import type { MultipartFile } from '@fastify/multipart';
import type { FileType } from '@clinic/shared';
import type { FastifyRequest } from 'fastify';
import { AppError } from '../../common/errors.ts';

export interface Upload {
  bytes: Buffer;
  type: FileType;
  /** The other form fields, not checked yet. */
  fields: Record<string, unknown>;
}

const SIGNATURES: readonly (readonly [FileType, Buffer])[] = [
  ['image/jpeg', Buffer.from([0xff, 0xd8, 0xff])],
  ['image/png', Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])],
  ['application/pdf', Buffer.from('%PDF-')],
];

/** Reads one uploaded file. Its type comes from its contents, whatever the sender claims. */
export async function readUpload(
  request: FastifyRequest,
  { maxMb, types }: { maxMb: number; types: readonly FileType[] },
): Promise<Upload> {
  const fields: Upload['fields'] = {};
  let bytes: Buffer | null = null;
  const limits = { fileSize: maxMb * 1024 * 1024, files: 1, fields: 10, fieldSize: 1_000 };
  for await (const part of request.parts({ limits })) {
    if (part.type === 'file') bytes = await readFile(part, maxMb);
    else fields[part.fieldname] = part.value;
  }
  if (!bytes?.length) throw new AppError('invalid_input', 'Choose a file first.');
  const type = SIGNATURES.find(([, signature]) => bytes.subarray(0, signature.length).equals(signature))?.[0];
  if (!type || !types.includes(type)) {
    const wanted = types.includes('application/pdf') ? 'a photo or a PDF' : 'a photo';
    throw new AppError('invalid_input', `This kind of file cannot be added. Choose ${wanted}.`);
  }
  return { bytes, type, fields };
}

async function readFile(part: MultipartFile, maxMb: number): Promise<Buffer> {
  try {
    return await part.toBuffer();
  } catch (error) {
    if ((error as { statusCode?: number }).statusCode !== 413) throw error;
    throw new AppError('invalid_input', `This file is too large. It can be up to ${maxMb} MB.`);
  }
}
