// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import type { FastifyBaseLogger } from 'fastify';
import { repeat } from '../../common/repeat.ts';
import { takeDue, takeDueRefunds } from './online-payments.repository.ts';
import { checkPayment, type PaymentDeps, processRefund } from './online-payments.service.ts';

const CHECK_MS = 10_000;

/** Finds money whose payer closed the app before it was recorded. */
export async function checkDuePayments(deps: PaymentDeps, log?: FastifyBaseLogger): Promise<void> {
  for (const id of await takeDue(deps.db)) {
    await checkPayment(deps, id).catch((error: unknown) => log?.warn(error));
  }
}

export async function sendDueRefunds(deps: PaymentDeps, log?: FastifyBaseLogger): Promise<void> {
  for (const refund of await takeDueRefunds(deps.db)) {
    await processRefund(deps, refund).catch((error: unknown) => log?.error(error));
  }
}

/** Returns a function that finishes the current run and stops. */
export function startPaymentJobs(deps: PaymentDeps, log: FastifyBaseLogger): () => Promise<void> {
  const jobs = [
    repeat(CHECK_MS, () => checkDuePayments(deps, log), log),
    repeat(CHECK_MS, () => sendDueRefunds(deps, log), log),
  ];
  return async () => void (await Promise.all(jobs.map((stop) => stop())));
}
