// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import { useQuery } from '@tanstack/react-query';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Alert, StyleSheet, View } from 'react-native';
import { nameFile } from '@/files/describe';
import { FileView } from '@/files/file-view';
import { myFiles, useMyChange } from '@/my/queries';
import { Button } from '@/ui/button';
import { ErrorNote, Pending } from '@/ui/feedback';
import { formatFullDate } from '@/ui/format';
import { Screen } from '@/ui/screen';
import { Text } from '@/ui/text';
import { colors, space } from '@/ui/theme';

export default function MyFileScreen() {
  const { id, fileId } = useLocalSearchParams<{ id: string; fileId: string }>();
  const router = useRouter();
  const { data: files, error, refetch } = useQuery(myFiles(id));
  const remove = useMyChange<{ id: string }>('remove_file');
  const file = files?.find((one) => one.id === fileId);

  const confirmRemoval = () =>
    Alert.alert('Remove this file?', 'The clinic can no longer see it either.', [
      { text: 'Keep it', style: 'cancel' },
      {
        text: 'Remove',
        style: 'destructive',
        onPress: () => remove.mutate({ id: fileId }, { onSuccess: () => router.back() }),
      },
    ]);
  return (
    <Screen back title="File">
      {!files && <Pending error={error} onRetry={() => void refetch()} />}
      {files && !file && remove.isIdle && <Text color={colors.muted}>This file is no longer here.</Text>}
      {file && (
        <>
          <View style={styles.head}>
            <Text variant="title">{nameFile(file)}</Text>
            <Text color={colors.muted}>
              {`${file.mine ? 'Added by you' : 'From the clinic'}, ${formatFullDate(file.addedOn)}`}
            </Text>
          </View>
          <FileView path={`/v1/me/files/${file.id}`} file={file} />
          <ErrorNote error={remove.error} />
          {file.canRemove && (
            <Button label="Remove file" kind="danger" busy={remove.isPending} onPress={confirmRemoval} />
          )}
        </>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({ head: { gap: space.xs } });
