// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { acceptBody, acceptReply, documentsReply } from './legal.schemas.ts';
import { LegalService } from './legal.service.ts';

const tags = ['Terms and privacy'];

export const legalRoutes: FastifyPluginAsyncZod = async (app) => {
  const legal = new LegalService(app.db, app.sessions);

  /** Public, so anyone can read the documents before signing in. */
  app.get(
    '/legal',
    { config: { public: true }, schema: { tags, response: { 200: documentsReply } } },
    async () => ({ documents: await legal.currentDocuments() }),
  );

  app.post(
    '/legal/accept',
    { config: { beforeTerms: true }, schema: { tags, body: acceptBody, response: { 200: acceptReply } } },
    async (request) => ({ session: await legal.accept(request.session, request.body.documentIds) }),
  );
};
