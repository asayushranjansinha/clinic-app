// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import { KeyRound, type LucideIcon, Pencil, Smartphone, UserPlus, UserRoundCheck, UserRoundX } from 'lucide-react-native';
import type { AuditEntry } from '@/api/types';
import { formatMoment } from '@/ui/format';
import { Row } from '@/ui/list';

const ACTIONS: Record<string, { icon: LucideIcon; describe: (name: string) => string }> = {
  'staff.added': { icon: UserPlus, describe: (name) => `Added ${name}` },
  'staff.updated': { icon: Pencil, describe: (name) => `Changed ${name}'s details` },
  'staff.switched_off': { icon: UserRoundX, describe: (name) => `Switched off ${name}` },
  'staff.switched_on': { icon: UserRoundCheck, describe: (name) => `Switched on ${name}` },
  'staff.password_reset': { icon: KeyRound, describe: (name) => `Reset ${name}'s password` },
  'device.signed_out': { icon: Smartphone, describe: (name) => `Signed ${name} out of a phone` },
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
