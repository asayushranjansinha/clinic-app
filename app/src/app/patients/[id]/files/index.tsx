// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import { useLocalSearchParams } from 'expo-router';
import { useRecord } from '@/api/queries';
import { FileRow } from '@/files/file-row';
import { Pending } from '@/ui/feedback';
import { List } from '@/ui/list';
import { Screen } from '@/ui/screen';

export default function FilesScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { data, error, refetch } = useRecord(id);
  return (
    <Screen back title="Files">
      {data ? (
        <List>
          {data.files.map((file) => (
            <FileRow key={file.id} patientId={id} file={file} today={data.today} />
          ))}
        </List>
      ) : (
        <Pending error={error} onRetry={() => void refetch()} />
      )}
    </Screen>
  );
}
