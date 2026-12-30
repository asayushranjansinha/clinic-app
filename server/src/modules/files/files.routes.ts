// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import multipart from '@fastify/multipart';
import { MAX_FILE_MB, MAX_LOGO_MB } from '@clinic/shared';
import type { FastifyReply } from 'fastify';
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { requirePermission } from '../../plugins/authentication.ts';
import type { StoredFile } from './files.repository.ts';
import { fileParams, newFileFields, newLogoFields, uploadReply } from './files.schemas.ts';
import { addPatientFile, getLogo, getPatientFile, setLogo } from './files.service.ts';
import { readUpload } from './upload.ts';

const tags = ['Files'];

export const filesRoutes: FastifyPluginAsyncZod = async (app) => {
  await app.register(multipart);
  const deps = { db: app.db, storage: app.storage };

  const send = async (reply: FastifyReply, { key, type }: StoredFile) =>
    reply.type(type).header('cache-control', 'private, no-store').send(await app.storage.read(key));

  app.post(
    '/patients/:id/files',
    {
      preHandler: requirePermission('clinical.write'),
      schema: { tags, consumes: ['multipart/form-data'], params: fileParams, response: { 200: uploadReply } },
    },
    async (request) => {
      const upload = await readUpload(request, {
        maxMb: MAX_FILE_MB,
        types: ['image/jpeg', 'image/png', 'application/pdf'],
      });
      const fields = newFileFields.parse(upload.fields);
      await addPatientFile(deps, request.session, request.params.id, fields, upload);
      return { id: fields.id };
    },
  );

  app.get(
    '/files/:id',
    { preHandler: requirePermission('clinical.read'), schema: { tags, params: fileParams } },
    async (request, reply) => send(reply, await getPatientFile(app.db, request.params.id)),
  );

  app.post(
    '/clinic/logo',
    {
      preHandler: requirePermission('settings.manage'),
      schema: { tags, consumes: ['multipart/form-data'], response: { 200: uploadReply } },
    },
    async (request) => {
      const upload = await readUpload(request, { maxMb: MAX_LOGO_MB, types: ['image/jpeg', 'image/png'] });
      const { id } = newLogoFields.parse(upload.fields);
      await setLogo(deps, request.session, id, upload);
      return { id };
    },
  );

  /** Shown before anyone signs in, like the clinic's name. */
  app.get('/clinic/logo', { config: { public: true }, schema: { tags } }, async (_request, reply) =>
    send(reply, await getLogo(app.db)),
  );
};
