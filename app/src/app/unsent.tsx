// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { type Href, useRouter } from 'expo-router';
import { Alert, StyleSheet, View } from 'react-native';
import { contentsOf, describeChange } from '@/offline/describe';
import type { Change } from '@/offline/changes';
import { outbox } from '@/offline/outbox';
import { useUnsent } from '@/offline/use-offline';
import { Button } from '@/ui/button';
import { formatMoment } from '@/ui/format';
import { List, Row } from '@/ui/list';
import { Screen } from '@/ui/screen';
import { Text } from '@/ui/text';
import { colors, radius, space } from '@/ui/theme';

/** Changes made on this phone that the clinic does not have yet. */
export default function Unsent() {
  const unsent = useUnsent();
  const refused = unsent.filter(({ problem }) => problem !== null);
  const waiting = unsent.filter(({ problem }) => problem === null);
  return (
    <Screen back title="Not sent yet">
      {unsent.length === 0 && <Text color={colors.muted}>Everything has reached the clinic.</Text>}
      {refused.length > 0 && (
        <View style={styles.section}>
          <Text variant="heading">Needs your attention</Text>
          {refused.map((change) => <Refused key={change.id} change={change} />)}
        </View>
      )}
      {waiting.length > 0 && (
        <View style={styles.section}>
          <Text variant="heading">Waiting for internet</Text>
          <Text color={colors.muted}>These are safe on this phone and go to the clinic by themselves.</Text>
          <List>
            {waiting.map((change) => (
              <Row
                key={change.id}
                title={`${describeChange(change)}, ${change.about}`}
                detail={formatMoment(new Date(change.madeAt).toISOString())}
              />
            ))}
          </List>
        </View>
      )}
    </Screen>
  );
}

/** Something the clinic could not save, with what was typed so it can be entered again. */
function Refused({ change }: { change: Change }) {
  const router = useRouter();
  const client = useQueryClient();
  const retry = useMutation({
    mutationFn: () => outbox.retry(change.id),
    onSettled: () => client.invalidateQueries(),
  });
  const contents = contentsOf(change);
  const page = pageOf(change);
  // Someone else's newer version is there to stay, so this has to be entered again on top of it.
  const canRetry = !('version' in change.input || 'replacesId' in change.input);
  const confirmRemoval = () =>
    Alert.alert('Remove this change?', 'It was not saved at the clinic, and it cannot be brought back.', [
      { text: 'Keep it', style: 'cancel' },
      { text: 'Remove', style: 'destructive', onPress: () => outbox.remove(change.id) },
    ]);
  return (
    <View style={styles.card}>
      <View style={styles.words}>
        <Text variant="label">{describeChange(change)}, {change.about}</Text>
        <Text variant="caption" color={colors.muted}>{formatMoment(new Date(change.madeAt).toISOString())}</Text>
      </View>
      <Text color={colors.danger}>{change.problem}</Text>
      {contents.length > 0 && <Text selectable>{contents.join('\n')}</Text>}
      <View style={styles.actions}>
        {canRetry && (
          <Button compact label="Try again" kind="soft" busy={retry.isPending} onPress={() => retry.mutate()} style={styles.action} />
        )}
        {!canRetry && page && (
          <Button compact label={page.label} kind="soft" onPress={() => router.push(page.href)} style={styles.action} />
        )}
        <Button compact label="Remove" kind="danger" disabled={retry.isPending} onPress={confirmRemoval} style={styles.action} />
      </View>
    </View>
  );
}

/** Where the current details of what was changed can be seen. */
function pageOf({ type, input }: Change): { label: string; href: Href } | null {
  switch (type) {
    case 'set_appointment_status':
    case 'set_appointment_urgent':
      return { label: 'Open visit', href: { pathname: '/appointments/[id]', params: { id: input.id } } };
    case 'update_patient':
      return { label: 'Open patient', href: { pathname: '/patients/[id]', params: { id: input.id } } };
    case 'save_visit':
    case 'issue_prescription':
      return { label: 'Open patient', href: { pathname: '/patients/[id]', params: { id: input.patientId } } };
    default:
      return null;
  }
}

const styles = StyleSheet.create({
  section: { gap: space.md },
  card: { gap: space.md, padding: space.lg, borderRadius: radius.lg, backgroundColor: colors.surface },
  words: { gap: 2 },
  actions: { flexDirection: 'row', gap: space.sm },
  action: { flex: 1 },
});
