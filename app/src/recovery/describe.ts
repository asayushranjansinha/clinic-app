// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import { formatMoney, formatPhone } from '@clinic/shared';
import type { FollowUp, FollowUpAction, LostReason } from '@/api/types';
import { formatDate } from '@/ui/format';

export const REASON_KINDS: readonly { value: LostReason['kind']; label: string }[] = [
  { value: 'treatment', label: 'Unfinished treatment' },
  { value: 'missed', label: 'Missed visit' },
  { value: 'check_up', label: 'Check-up due' },
  { value: 'dues', label: 'Money to pay' },
];

const DONE: Record<FollowUpAction, string> = {
  called: 'Called',
  messaged: 'Messaged',
  snoozed: 'Reminder set',
  not_returning: 'Not coming back',
  reopened: 'Put back on the list',
};

export function describeReason(reason: LostReason, today: string): { title: string; detail: string } {
  const since = formatDate(reason.since, today);
  switch (reason.kind) {
    case 'treatment': {
      const { title, sessionsDone, sessionsPlanned, doctorName } = reason;
      return {
        title: `${title} not finished`,
        detail: `${sessionsDone} of ${sessionsPlanned} visits done, next was due ${since} · ${doctorName}`,
      };
    }
    case 'missed':
      return { title: 'Missed a visit', detail: `${since} · ${reason.doctorName}` };
    case 'check_up':
      return { title: 'Check-up due', detail: `Was to come back by ${since} · ${reason.doctorName}` };
    case 'dues':
      return { title: `${formatMoney(reason.amount)} to pay`, detail: `Last bill or payment on ${since}` };
  }
}

/** What was done, such as "Reminder set for Thu, 7 Jan", and when and by whom. */
export function describeFollowUp(
  { action, snoozeUntil, on, byName }: FollowUp,
  today: string,
): { title: string; detail: string } {
  return {
    title: snoozeUntil ? `${DONE[action]} for ${formatDate(snoozeUntil, today)}` : DONE[action],
    detail: `${formatDate(on, today)}, ${byName}`,
  };
}

/**
 * What to send a patient. Phones are often shared by a family, so it names neither the
 * treatment nor the illness.
 */
export function writeMessage(
  { fullName }: { fullName: string },
  reason: LostReason,
  clinic: { name: string; phone: string },
): string {
  const call = `Please call us on ${formatPhone(clinic.phone)}`;
  const body = {
    treatment: `your next visit is due. ${call} to choose a day that suits you.`,
    missed: `we missed you at your last visit. ${call} to choose another day.`,
    check_up: `it is time for your check-up. ${call} to choose a day that suits you.`,
    dues: `this is a reminder that ${reason.kind === 'dues' ? formatMoney(reason.amount) : 'a payment'} is still to be paid. ${call} if you have any question.`,
  }[reason.kind];
  return `Hello ${fullName}, this is ${clinic.name}. We hope you are well, and ${body}`;
}
