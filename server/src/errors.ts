// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

export type ErrorCode =
  | 'invalid_input'
  | 'signed_out'
  | 'wrong_credentials'
  | 'wrong_code'
  | 'not_allowed'
  | 'terms_required'
  | 'not_found'
  | 'conflict'
  | 'too_many_requests'
  | 'internal';

const STATUS: Record<ErrorCode, number> = {
  invalid_input: 400,
  signed_out: 401,
  wrong_credentials: 401,
  wrong_code: 401,
  not_allowed: 403,
  terms_required: 403,
  not_found: 404,
  conflict: 409,
  too_many_requests: 429,
  internal: 500,
};

/** An expected failure whose message is safe, and useful, to show to the person. */
export class AppError extends Error {
  readonly code: ErrorCode;
  readonly details: Record<string, unknown> | undefined;

  constructor(code: ErrorCode, message: string, details?: Record<string, unknown>) {
    super(message);
    this.code = code;
    this.details = details;
  }

  get status(): number {
    return STATUS[this.code];
  }
}
