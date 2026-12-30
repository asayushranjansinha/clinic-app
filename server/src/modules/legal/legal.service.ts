// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import { AppError } from '../../common/errors.ts';
import type { Pool } from '../../db/pool.ts';
import type { Session } from '../sessions/sessions.schemas.ts';
import type { SessionsService } from '../sessions/sessions.service.ts';
import * as legal from './legal.repository.ts';
import type { LegalDocument } from './legal.schemas.ts';

export class LegalService {
  readonly #pool: Pool;
  readonly #sessions: SessionsService;

  constructor(pool: Pool, sessions: SessionsService) {
    this.#pool = pool;
    this.#sessions = sessions;
  }

  currentDocuments(): Promise<LegalDocument[]> {
    return legal.findCurrentDocuments(this.#pool);
  }

  /**
   * Saves that this person accepted the versions they were shown. The app names them, so
   * a version published while they were reading is never accepted unseen.
   */
  async accept({ deviceId, user }: Session, documentIds: string[]): Promise<Session> {
    await legal.insertAcceptances(this.#pool, { userId: user.id, deviceId, documentIds });
    const session = await this.#sessions.load(deviceId);
    if (session.termsPending) {
      throw new AppError('conflict', 'These documents were just updated. Please read the new version.');
    }
    return session;
  }
}
