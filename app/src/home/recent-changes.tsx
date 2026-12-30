// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import { StyleSheet, View } from 'react-native';
import { useAuditLog } from '@/api/queries';
import { AuditRow } from '@/audit/audit-row';
import { List } from '@/ui/list';
import { Text } from '@/ui/text';
import { space } from '@/ui/theme';

const SHOWN = 3;

/** The latest entries of the activity log. Absent until there is something to show. */
export function RecentChanges() {
  const { data: entries } = useAuditLog();
  if (!entries?.length) return null;
  return (
    <View style={styles.section}>
      <Text variant="heading">Recent changes</Text>
      <List>
        {entries.slice(0, SHOWN).map((entry) => <AuditRow key={entry.seq} entry={entry} />)}
      </List>
    </View>
  );
}

const styles = StyleSheet.create({ section: { gap: space.md } });
