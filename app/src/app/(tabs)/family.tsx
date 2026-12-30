// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import { RELATIONS } from '@clinic/shared';
import { useRouter } from 'expo-router';
import { UserPlus } from 'lucide-react-native';
import { useMyPeople } from '@/my/queries';
import { Avatar } from '@/ui/avatar';
import { Button } from '@/ui/button';
import { Chip } from '@/ui/chip';
import { Pending } from '@/ui/feedback';
import { List, Row } from '@/ui/list';
import { Screen } from '@/ui/screen';
import { Text } from '@/ui/text';
import { colors } from '@/ui/theme';

/** Everyone this login books for. */
export default function Family() {
  const router = useRouter();
  const { data: people, error, refetch } = useMyPeople();
  return (
    <Screen title="Family" softTitle="who you book for" onRefresh={refetch}>
      {!people && <Pending error={error} onRetry={() => void refetch()} />}
      {people?.length === 0 && <Text color={colors.muted}>Add yourself, a child or a parent. You can then book visits for them.</Text>}
      {people && people.length > 0 && (
        <List>
          {people.map(({ id, fullName, relation, confirmed }) => (
            <Row
              key={id}
              leading={<Avatar name={fullName} />}
              title={fullName}
              detail={RELATIONS[relation]}
              trailing={!confirmed && <Chip label="Not confirmed yet" tone="neutral" />}
              onPress={() => router.push({ pathname: '/my/people/[id]', params: { id } })}
            />
          ))}
        </List>
      )}
      {people && <Button label="Add someone" icon={UserPlus} kind="soft" onPress={() => router.push('/my/people/new')} />}
    </Screen>
  );
}
