// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import fp from 'fastify-plugin';
import { hasZodFastifySchemaValidationErrors } from 'fastify-type-provider-zod';
import { ZodError } from 'zod';
import { AppError, type ErrorCode } from '../common/errors.ts';

const CHECK_INPUT = 'Please check what you entered.';
const body = (code: ErrorCode, message: string, details?: object) => ({ error: { code, message, ...details } });

/** Gives every failure the same shape: { error: { code, message } }. */
export const errorHandling = fp(
  async (app) => {
    app.setErrorHandler((error, request, reply) => {
      if (error instanceof AppError) {
        return reply.status(error.status).send(body(error.code, error.message, error.details));
      }
      if (hasZodFastifySchemaValidationErrors(error)) {
        return reply.status(400).send(body('invalid_input', error.validation[0]?.message ?? CHECK_INPUT));
      }
      // An operation's input is checked inside the service, once its type is known.
      if (error instanceof ZodError) {
        return reply.status(400).send(body('invalid_input', error.issues[0]?.message ?? CHECK_INPUT));
      }
      const status = (error as { statusCode?: number }).statusCode ?? 500;
      if (status === 429) return reply.status(429).send(body('too_many_requests', 'Too many tries. Please wait a minute and try again.'));
      if (status < 500) return reply.status(status).send(body('invalid_input', 'The request was not understood.'));
      request.log.error(error);
      return reply.status(500).send(body('internal', 'Something went wrong. Please try again.'));
    });

    app.setNotFoundHandler((_request, reply) => reply.status(404).send(body('not_found', 'There is nothing here.')));
  },
  { name: 'error-handling' },
);
