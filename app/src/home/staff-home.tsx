// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import { RequestsNote } from '@/access/requests-note';
import { brand } from '@/brand';
import { usePermissions, useSession } from '@/session/use-session';
import { describeRoles } from '@/team/roles';
import { DoctorsToday } from '@/schedule/doctors-today';
import { Chip } from '@/ui/chip';
import { Screen } from '@/ui/screen';
import { ClinicCard } from './clinic-card';
import { Greeting } from './greeting';
import { MoneyLinks } from './money-links';
import { RecentChanges } from './recent-changes';
import { TeamNumbers } from './team-numbers';
import { TodayNumbers } from './today-numbers';

export function StaffHome() {
  const user = useSession()?.user;
  const may = usePermissions();
  if (!user) return null;
  return (
    <Screen header={<Greeting name={user.name} />} title="Your clinic" softTitle="at a glance">
      <ClinicCard
        label="Signed in to"
        title={brand.clinicName}
        detail={describeRoles(user)}
        chip={<Chip label="Staff" />}
      />
      {may('schedule.manage') && (
        <>
          <RequestsNote />
          <TodayNumbers />
          <DoctorsToday />
        </>
      )}
      <MoneyLinks />
      {may('staff.manage') && <TeamNumbers />}
      {may('audit.view') && <RecentChanges />}
    </Screen>
  );
}
