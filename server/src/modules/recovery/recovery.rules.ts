// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import { addDays } from '@clinic/shared';
import type { FollowUp, Reason, Standing } from './recovery.schemas.ts';

/** Care that stopped halfway matters most. Money alone comes last. */
const ORDER: readonly Reason['kind'][] = ['treatment', 'missed', 'check_up', 'dues'];

/** After a call or a message, people get this long to answer before they are listed to contact again. */
const ANSWER_DAYS = 7;

/** The main reason first. Among equals, the one that has waited longest. */
export function sortReasons(reasons: readonly Reason[]): Reason[] {
  return [...reasons].sort(
    (a, b) => ORDER.indexOf(a.kind) - ORDER.indexOf(b.kind) || a.since.localeCompare(b.since),
  );
}

export interface LatestFollowUp extends FollowUp {
  /** Whether the patient visited or booked after it, which makes it a closed chapter. */
  cameBack: boolean;
}

/** Whether someone should be contacted now, given why and what was last done about it. */
export function standingOf(reasons: readonly Reason[], latest: LatestFollowUp | null, today: string): Standing {
  if (reasons.length === 0) return 'settled';
  if (!latest || latest.cameBack) return 'to_contact';
  switch (latest.action) {
    case 'snoozed':
      return today < latest.snoozeUntil! ? 'snoozed' : 'to_contact';
    case 'not_returning':
      return 'not_returning';
    case 'called':
    case 'messaged': {
      // Something that came up since was not part of that conversation.
      const isAbout = reasons.every(({ since }) => since <= latest.on);
      return isAbout && today < addDays(latest.on, ANSWER_DAYS) ? 'contacted' : 'to_contact';
    }
    case 'reopened':
      return 'to_contact';
  }
}
