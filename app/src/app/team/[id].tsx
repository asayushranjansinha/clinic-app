// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import { useLocalSearchParams } from 'expo-router';
import { useStaff } from '@/api/queries';
import { EditStaff } from '@/team/edit-staff';
import { NewStaff } from '@/team/new-staff';
import { Pending } from '@/ui/feedback';
import { Screen } from '@/ui/screen';

export default function StaffMemberScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { data: staff, error, refetch } = useStaff();
  if (id === 'new') return <NewStaff />;

  const person = staff?.find((candidate) => candidate.id === id);
  if (!person) {
    return (
      <Screen back title="Team member">
        <Pending error={error} onRetry={() => void refetch()} />
      </Screen>
    );
  }
  // A new version means new values, so the form starts again from them.
  return <EditStaff key={person.version} person={person} />;
}
