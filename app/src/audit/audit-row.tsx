// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import {
  BellRing,
  Banknote,
  Building2,
  CalendarCheck,
  CalendarClock,
  CalendarOff,
  CalendarPlus,
  CalendarX,
  CircleCheck,
  ClipboardPen,
  Clock,
  FileText,
  HandCoins,
  NotebookPen,
  ReceiptText,
  ScanLine,
  Tag,
  KeyRound,
  DoorOpen,
  type LucideIcon,
  Pencil,
  Pill,
  Smartphone,
  UserPlus,
  UserRoundCheck,
  UserRoundX,
} from 'lucide-react-native';
import type { AuditEntry } from '@/api/types';
import { formatMoment } from '@/ui/format';
import { Row } from '@/ui/list';

const ACTIONS: Record<string, { icon: LucideIcon; describe: (name: string) => string }> = {
  'staff.added': { icon: UserPlus, describe: (name) => `Added ${name}` },
  'staff.updated': { icon: Pencil, describe: (name) => `Changed ${name}'s details` },
  'staff.switched_off': { icon: UserRoundX, describe: (name) => `Removed ${name} from the team` },
  'staff.switched_on': { icon: UserRoundCheck, describe: (name) => `Added ${name} back to the team` },
  'staff.password_reset': { icon: KeyRound, describe: (name) => `Reset ${name}'s password` },
  'device.signed_out': { icon: Smartphone, describe: (name) => `Signed ${name} out of a phone` },
  'hours.changed': { icon: Clock, describe: (name) => `Changed ${name}'s working hours` },
  'hours.removed': { icon: Clock, describe: (name) => `Removed some of ${name}'s working hours` },
  'time_off.added': { icon: CalendarOff, describe: (name) => `Added time off for ${name}` },
  'time_off.removed': { icon: CalendarCheck, describe: (name) => `Removed time off for ${name}` },
  'appointment.booked': { icon: CalendarPlus, describe: (name) => `Booked a visit for ${name}` },
  'appointment.moved': { icon: CalendarClock, describe: (name) => `Moved ${name}'s visit` },
  'appointment.expected': { icon: CalendarClock, describe: (name) => `Marked ${name} as not here yet` },
  'appointment.arrived': { icon: UserRoundCheck, describe: (name) => `Marked ${name} as waiting` },
  'appointment.called_in': { icon: DoorOpen, describe: (name) => `Called ${name} in` },
  'appointment.done': { icon: CircleCheck, describe: (name) => `Finished ${name}'s visit` },
  'appointment.missed': { icon: CalendarX, describe: (name) => `Marked ${name}'s visit as missed` },
  'appointment.cancelled': { icon: CalendarX, describe: (name) => `Cancelled ${name}'s visit` },
  'appointment.urgent': { icon: BellRing, describe: (name) => `Marked ${name} as an emergency` },
  'appointment.not_urgent': { icon: BellRing, describe: (name) => `${name} is no longer an emergency` },
  'visit.started': { icon: NotebookPen, describe: (name) => `Started visit notes for ${name}` },
  'visit.updated': { icon: NotebookPen, describe: (name) => `Changed visit notes of ${name}` },
  'visit.finished': { icon: NotebookPen, describe: (name) => `Finished visit notes for ${name}` },
  'prescription.issued': { icon: Pill, describe: (name) => `Wrote a prescription for ${name}` },
  'prescription.replaced': { icon: Pill, describe: (name) => `Changed a prescription of ${name}` },
  'prescription.withdrawn': { icon: Pill, describe: (name) => `Took back a prescription of ${name}` },
  'prescription_set.added': { icon: Pill, describe: (name) => `Saved a set of medicines for ${name}` },
  'prescription_set.removed': { icon: Pill, describe: (name) => `Removed a set of medicines of ${name}` },
  'file.added': { icon: FileText, describe: (name) => `Added a file for ${name}` },
  'file.changed': { icon: FileText, describe: (name) => `Changed the details of a file of ${name}` },
  'file.shared': { icon: FileText, describe: (name) => `Let ${name} see a file` },
  'file.unshared': { icon: FileText, describe: (name) => `Hid a file from ${name}` },
  'file.removed': { icon: FileText, describe: (name) => `Removed a file of ${name}` },
  'treatment.added': { icon: ClipboardPen, describe: (name) => `Planned a treatment for ${name}` },
  'treatment.changed': { icon: ClipboardPen, describe: (name) => `Changed a treatment plan of ${name}` },
  'treatment.started': { icon: ClipboardPen, describe: (name) => `Started a treatment for ${name}` },
  'treatment.finished': { icon: ClipboardPen, describe: (name) => `Completed a treatment of ${name}` },
  'treatment.stopped': { icon: ClipboardPen, describe: (name) => `Stopped a treatment of ${name}` },
  'condition.added': { icon: ScanLine, describe: (name) => `Marked a condition for ${name}` },
  'condition.removed': { icon: ScanLine, describe: (name) => `Removed a condition of ${name}` },
  'bill.added': { icon: ReceiptText, describe: (name) => `Made a bill for ${name}` },
  'bill.discounted': { icon: ReceiptText, describe: (name) => `Changed the discount on a bill of ${name}` },
  'bill.cancelled': { icon: ReceiptText, describe: (name) => `Cancelled a bill of ${name}` },
  'payment.taken': { icon: HandCoins, describe: (name) => `Took a payment from ${name}` },
  'payment.given_back': { icon: HandCoins, describe: (name) => `Gave money back to ${name}` },
  'payment.cancelled': { icon: HandCoins, describe: (name) => `Cancelled a payment entry of ${name}` },
  'cash.counted': { icon: Banknote, describe: () => 'Counted the cash' },
  'clinic.updated': { icon: Building2, describe: () => "Changed the clinic's details" },
  'clinic.logo_changed': { icon: Building2, describe: () => "Changed the clinic's logo" },
  'clinic.logo_removed': { icon: Building2, describe: () => "Removed the clinic's logo" },
  'clinic.specialties_changed': { icon: Building2, describe: () => "Changed the clinic's specialties" },
  'service.added': { icon: Tag, describe: (name) => `Added ${name} to the price list` },
  'service.updated': { icon: Tag, describe: (name) => `Changed ${name} on the price list` },
  'service.archived': { icon: Tag, describe: (name) => `Stopped offering ${name}` },
  'service.restored': { icon: Tag, describe: (name) => `Offers ${name} again` },
  'patient.added': { icon: UserPlus, describe: (name) => `Registered ${name}` },
  'patient.updated': { icon: Pencil, describe: (name) => `Changed ${name}'s details` },
  'patient.archived': { icon: UserRoundX, describe: (name) => `Removed ${name} from the patient list` },
  'patient.restored': { icon: UserRoundCheck, describe: (name) => `Added ${name} back to the patient list` },
};

export function AuditRow({ entry }: { entry: AuditEntry }) {
  const action = ACTIONS[entry.action];
  return (
    <Row
      icon={action?.icon ?? Pencil}
      title={action?.describe(entry.aboutName ?? 'someone') ?? entry.action}
      detail={`By ${entry.byName ?? 'the system'}, ${formatMoment(entry.at)}`}
    />
  );
}
