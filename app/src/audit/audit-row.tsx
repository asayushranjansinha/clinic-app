// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import {
  CalendarCheck,
  CalendarOff,
  Clock,
  KeyRound,
  type LucideIcon,
  Pencil,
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
