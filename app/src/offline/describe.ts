// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import { describeMedicine, findReadingPart, formatMoney, formatPhone, formatTime, PAYMENT_MODES } from '@clinic/shared';
import { STATUS } from '@/appointments/describe';
import { formatFullDate } from '@/ui/format';
import type { Change } from './changes';

export function describeChange({ type, input }: Change): string {
  switch (type) {
    case 'add_patient':
      return 'New patient';
    case 'update_patient':
      return 'Changed details';
    case 'book_appointment':
      return input.when.kind === 'now' ? 'Added to waiting' : 'Booked visit';
    case 'set_appointment_status':
      return `Visit marked "${STATUS[input.status]}"`;
    case 'set_appointment_urgent':
      return input.urgent ? 'Marked as emergency' : 'Not an emergency';
    case 'save_visit':
      return 'Visit notes';
    case 'issue_prescription':
      return input.items.length > 0 ? 'Prescription' : 'Prescription taken back';
    case 'take_payment':
      return `Payment of ${formatMoney(input.amount)}`;
  }
}

/** What was typed, so nothing has to be remembered if it must be entered again. */
export function contentsOf({ type, input }: Change): string[] {
  switch (type) {
    case 'add_patient':
    case 'update_patient': {
      const { fullName, phone, birthYear, allergies } = input.details;
      return [
        fullName,
        phone ? formatPhone(phone) : '',
        birthYear ? `Born in ${birthYear}` : '',
        allergies.length ? `Allergic to ${allergies.join(', ')}` : '',
      ].filter(Boolean);
    }
    case 'book_appointment': {
      const { when, reason } = input;
      const day = when.kind === 'now' ? '' : formatFullDate(when.date);
      return [when.kind === 'time' ? `${day}, ${formatTime(when.time)}` : day, reason ?? ''].filter(Boolean);
    }
    case 'save_visit':
      return [
        ...Object.values(input.answers).map((answer) => (Array.isArray(answer) ? answer.join(', ') : String(answer))),
        ...input.readings.map(({ type: reading, value }) => {
          const part = findReadingPart(reading);
          return `${part?.label ?? reading}: ${value} ${part?.unit ?? ''}`.trim();
        }),
        ...input.work.flatMap(({ workDone }) => workDone ?? []),
        input.patientSummary ?? '',
        input.notes ?? '',
        input.returnBy ? `Come back by ${formatFullDate(input.returnBy)}` : '',
      ].filter(Boolean);
    case 'issue_prescription':
      return [...input.items.map((item) => `${item.name}: ${describeMedicine(item)}`), input.advice ?? ''].filter(Boolean);
    case 'take_payment':
      return [`Paid by ${PAYMENT_MODES[input.mode]}`];
    default:
      return [];
  }
}
