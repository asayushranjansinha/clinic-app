// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import multipart from '@fastify/multipart';
import { MAX_FILE_MB } from '@clinic/shared';
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { requirePatient } from '../../plugins/authentication.ts';
import { uploadReply } from '../files/files.schemas.ts';
import { sendFile } from '../files/send-file.ts';
import { readUpload } from '../files/upload.ts';
import { idParams } from './me.schemas.ts';
import { myAccountReply, myFileFields, myFilesReply, myHistoryReply, myRecordReply } from './records.schemas.ts';
import { addMyFile, getMyAccount, getMyFile, getMyFiles, getMyHistory, getMyRecord } from './records.service.ts';

const tags = ['Patient side'];

/** What a patient may read of a person's record. Everything here starts from the signed-in login. */
export const recordsRoutes: FastifyPluginAsyncZod = async (app) => {
  await app.register(multipart);
  app.addHook('preHandler', requirePatient);

  app.get(
    '/me/people/:id/record',
    { schema: { tags, params: idParams, response: { 200: myRecordReply } } },
    async (request) => getMyRecord(app.db, request.session.user.id, request.params.id),
  );

  app.get(
    '/me/people/:id/account',
    { schema: { tags, params: idParams, response: { 200: myAccountReply } } },
    async (request) =>
      getMyAccount(app.db, request.session.user.id, request.params.id, { paysOnline: app.gateway !== null }),
  );

  app.get(
    '/me/people/:id/history',
    { schema: { tags, params: idParams, response: { 200: myHistoryReply } } },
    async (request) => getMyHistory(app.db, request.session.user.id, request.params.id),
  );

  app.get(
    '/me/people/:id/files',
    { schema: { tags, params: idParams, response: { 200: myFilesReply } } },
    async (request) => ({ files: await getMyFiles(app.db, request.session.user.id, request.params.id) }),
  );

  app.post(
    '/me/people/:id/files',
    { schema: { tags, consumes: ['multipart/form-data'], params: idParams, response: { 200: uploadReply } } },
    async (request) => {
      const upload = await readUpload(request, { maxMb: MAX_FILE_MB, types: ['image/jpeg', 'image/png', 'application/pdf'] });
      const fields = myFileFields.parse(upload.fields);
      await addMyFile({ db: app.db, storage: app.storage }, request.session, request.params.id, fields, upload);
      return { id: fields.id };
    },
  );

  app.get('/me/files/:id', { schema: { tags, params: idParams } }, async (request, reply) =>
    sendFile(reply, app.storage, await getMyFile(app.db, request.session.user.id, request.params.id)),
  );
};
