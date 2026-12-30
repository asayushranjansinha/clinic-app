// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import { useLocalSearchParams, useRouter } from 'expo-router';
import { useOperation, useRecord } from '@/api/queries';
import { FileDetails } from '@/files/file-details';
import { Pending } from '@/ui/feedback';
import { Screen } from '@/ui/screen';
import { Text } from '@/ui/text';

export default function FileScreen() {
  const { id, fileId } = useLocalSearchParams<{ id: string; fileId: string }>();
  const { data, error, refetch } = useRecord(id);
  const router = useRouter();
  // The page removes the file, not its details: they disappear with the file, before they could close the page.
  const remove = useOperation('remove_file');
  const file = data?.files.find((one) => one.id === fileId);
  return (
    <Screen back title="File">
      {!data && <Pending error={error} onRetry={() => void refetch()} />}
      {data && !file && remove.isIdle && <Text>This file is no longer in the record.</Text>}
      {file && (
        <FileDetails
          file={file}
          remove={{
            start: () => remove.mutate({ id: file.id }, { onSuccess: () => router.back() }),
            isBusy: remove.isPending,
            error: remove.error,
          }}
        />
      )}
    </Screen>
  );
}
