// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import { useRouter } from 'expo-router';
import { Plus } from 'lucide-react-native';
import { RefreshControl } from 'react-native';
import { useStaff } from '@/api/queries';
import { describeRoles } from '@/team/roles';
import { Avatar } from '@/ui/avatar';
import { Button } from '@/ui/button';
import { Chip } from '@/ui/chip';
import { Pending } from '@/ui/feedback';
import { List, Row } from '@/ui/list';
import { Screen } from '@/ui/screen';

export default function Team() {
  const router = useRouter();
  const { data: staff, error, refetch, isRefetching } = useStaff();
  const open = (id: string) => router.push({ pathname: '/team/[id]', params: { id } });
  return (
    <Screen
      title="Your team"
      softTitle="and their roles"
      refreshControl={<RefreshControl refreshing={isRefetching} onRefresh={() => void refetch()} />}
    >
      {staff ? (
        <List>
          {staff.map((person) => (
            <Row
              key={person.id}
              leading={<Avatar name={person.name} />}
              title={person.name}
              detail={describeRoles(person)}
              trailing={!person.active && <Chip label="Left the team" tone="neutral" />}
              onPress={() => open(person.id)}
            />
          ))}
        </List>
      ) : (
        <Pending error={error} onRetry={() => void refetch()} />
      )}
      <Button label="Add someone" icon={Plus} onPress={() => open('new')} />
    </Screen>
  );
}
