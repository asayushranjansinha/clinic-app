// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { transaction } from '../../db/pool.ts';
import { okReply } from '../auth/auth.schemas.ts';
import { savePushToken } from './notifications.repository.ts';
import { pushTokenBody } from './notifications.schemas.ts';

export const notificationsRoutes: FastifyPluginAsyncZod = async (app) => {
  /** Where to reach the phone this request comes from. */
  app.post(
    '/devices/push-token',
    { schema: { tags: ['Notifications'], body: pushTokenBody, response: { 200: okReply } } },
    async (request) => {
      await transaction(app.db, (tx) => savePushToken(tx, request.session.deviceId, request.body.token));
      return { ok: true as const };
    },
  );
};
