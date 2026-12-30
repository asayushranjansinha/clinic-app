// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import { Eye, EyeOff, Pencil } from 'lucide-react-native';
import { useState } from 'react';
import { Alert, StyleSheet, View } from 'react-native';
import { useOperation } from '@/api/queries';
import type { PatientFile } from '@/api/types';
import { usePermissions } from '@/session/use-session';
import { Button } from '@/ui/button';
import { Chip } from '@/ui/chip';
import { ErrorNote } from '@/ui/feedback';
import { formatFullDate } from '@/ui/format';
import { Text } from '@/ui/text';
import { colors, space } from '@/ui/theme';
import { nameFile } from './describe';
import { type FileDraft, FileFields } from './file-fields';
import { FileView } from './file-view';

interface Removal {
  start: () => void;
  isBusy: boolean;
  error: Error | null;
}

/** One file, and what a doctor can do with it. */
export function FileDetails({ file, remove }: { file: PatientFile; remove: Removal }) {
  const may = usePermissions();
  const [draft, setDraft] = useState<FileDraft | null>(null);
  const update = useOperation('update_file');
  const share = useOperation('share_file');

  const confirmRemoving = () =>
    Alert.alert('Remove this file?', "It leaves the patient's record, and the patient can no longer see it.", [
      { text: 'Keep it', style: 'cancel' },
      {
        text: 'Remove',
        style: 'destructive',
        onPress: remove.start,
      },
    ]);
  return (
    <>
      <View style={styles.head}>
        <Text variant="title">{nameFile(file)}</Text>
        <Text color={colors.muted}>{`Added by ${file.addedBy.name}, ${formatFullDate(file.addedOn)}`}</Text>
        <Chip label={file.shared ? 'Patient can see it' : 'Only doctors see it'} tone={file.shared ? 'highlight' : 'neutral'} />
      </View>
      <FileView path={`/v1/files/${file.id}`} file={file} />
      {may('clinical.write') && draft && (
        <>
          <FileFields draft={draft} onChange={setDraft} />
          <ErrorNote error={update.error} />
          <Button
            label="Save changes"
            busy={update.isPending}
            onPress={() => update.mutate({ id: file.id, ...draft }, { onSuccess: () => setDraft(null) })}
          />
          <Button label="Cancel" kind="quiet" disabled={update.isPending} onPress={() => setDraft(null)} />
        </>
      )}
      {may('clinical.write') && !draft && (
        <>
          <Button
            label={file.shared ? 'Hide from the patient' : 'Let the patient see it'}
            kind={file.shared ? 'soft' : 'accent'}
            icon={file.shared ? EyeOff : Eye}
            busy={share.isPending}
            onPress={() => share.mutate({ id: file.id, shared: !file.shared })}
          />
          <Button
            label="Change name or kind"
            kind="soft"
            icon={Pencil}
            onPress={() => setDraft({ kind: file.kind, title: file.title ?? '' })}
          />
          <ErrorNote error={share.error ?? remove.error} />
          <Button label="Remove file" kind="danger" busy={remove.isBusy} onPress={confirmRemoving} />
        </>
      )}
    </>
  );
}

const styles = StyleSheet.create({ head: { gap: space.xs, alignItems: 'flex-start' } });
