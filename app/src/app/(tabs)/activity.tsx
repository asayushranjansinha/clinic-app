// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import { RefreshControl } from 'react-native';
import { useAuditLog } from '@/api/queries';
import { AuditRow } from '@/audit/audit-row';
import { Pending } from '@/ui/feedback';
import { List } from '@/ui/list';
import { Screen } from '@/ui/screen';
import { Text } from '@/ui/text';
import { colors } from '@/ui/theme';

export default function Activity() {
  const { data: entries, error, refetch, isRefetching } = useAuditLog();
  return (
    <Screen
      title="Activity,"
      softTitle="who changed what"
      refreshControl={<RefreshControl refreshing={isRefetching} onRefresh={() => void refetch()} />}
    >
      {!entries && <Pending error={error} onRetry={() => void refetch()} />}
      {entries?.length === 0 && <Text color={colors.muted}>Changes made by your team will appear here.</Text>}
      {entries && entries.length > 0 && (
        <List>
          {entries.map((entry) => <AuditRow key={entry.seq} entry={entry} />)}
        </List>
      )}
    </Screen>
  );
}
