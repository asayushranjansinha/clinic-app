// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import { can } from '@clinic/shared';
import { brand } from '@/brand';
import { useSession } from '@/session/use-session';
import { describeRoles } from '@/team/roles';
import { Chip } from '@/ui/chip';
import { Screen } from '@/ui/screen';
import { ClinicCard } from './clinic-card';
import { Greeting } from './greeting';
import { RecentChanges } from './recent-changes';
import { TeamNumbers } from './team-numbers';

export function StaffHome() {
  const user = useSession()?.user;
  if (!user) return null;
  return (
    <Screen header={<Greeting name={user.name} />} title="Your clinic" softTitle="at a glance">
      <ClinicCard
        label="Signed in to"
        title={brand.clinicName}
        detail={describeRoles(user)}
        chip={<Chip label="Staff" />}
      />
      {can(user, 'staff.manage') && <TeamNumbers />}
      {can(user, 'audit.view') && <RecentChanges />}
    </Screen>
  );
}
