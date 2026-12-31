// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import { runsDesk } from '@clinic/shared';
import { useQueryClient } from '@tanstack/react-query';
import { RequestsNote } from '@/access/requests-note';
import { useClinicName } from '@/api/queries';
import { usePermissions, useSession } from '@/session/use-session';
import { describeRoles } from '@/team/roles';
import { TurnOnNotifications } from '@/notifications/notification-rows';
import { DoctorsToday } from '@/schedule/doctors-today';
import { Chip } from '@/ui/chip';
import { Screen } from '@/ui/screen';
import { ClinicCard } from './clinic-card';
import { CodeUsageNote } from './code-usage-note';
import { Greeting } from './greeting';
import { MoneyLinks } from './money-links';
import { RecentChanges } from './recent-changes';
import { RecoveryLink } from './recovery-link';
import { TeamNumbers } from './team-numbers';
import { TodayNumbers } from './today-numbers';

export function StaffHome() {
  const user = useSession()?.user;
  const may = usePermissions();
  const queries = useQueryClient();
  const clinicName = useClinicName();
  if (!user) return null;
  return (
    <Screen
      header={<Greeting name={user.name} />}
      title="Your clinic"
      softTitle="at a glance"
      // Each part of the page loads its own data.
      onRefresh={() => queries.refetchQueries({ type: 'active' })}
    >
      <ClinicCard
        label="Signed in to"
        title={clinicName}
        detail={describeRoles(user)}
        chip={<Chip label="Staff" />}
      />
      {may('settings.manage') && <CodeUsageNote />}
      {may('schedule.manage') && (
        <>
          <RequestsNote />
          {runsDesk(user) && <TurnOnNotifications detail="Hear about new requests and online payments" />}
          <TodayNumbers />
          <DoctorsToday />
        </>
      )}
      {may('recovery.view') && <RecoveryLink />}
      <MoneyLinks />
      {may('staff.manage') && <TeamNumbers />}
      {may('audit.view') && <RecentChanges />}
    </Screen>
  );
}
