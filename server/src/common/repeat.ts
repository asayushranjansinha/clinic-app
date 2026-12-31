// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import type { FastifyBaseLogger } from 'fastify';

/** Runs a job again and again, never two at once. The returned function finishes the current run and stops. */
export function repeat(everyMs: number, job: () => Promise<unknown>, log: FastifyBaseLogger): () => Promise<void> {
  let stopped = false;
  let timer: NodeJS.Timeout | undefined;
  let running = Promise.resolve();
  const run = async () => {
    try {
      await job();
    } catch (error) {
      log.error(error);
    }
    if (!stopped) schedule(everyMs);
  };
  const schedule = (delayMs: number) => {
    timer = setTimeout(() => (running = run()), delayMs);
    timer.unref();
  };
  schedule(0);
  return () => {
    stopped = true;
    clearTimeout(timer);
    return running;
  };
}
