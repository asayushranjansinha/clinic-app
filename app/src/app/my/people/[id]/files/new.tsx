// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { NewFileForm } from '@/files/new-file-form';
import type { PickedFile } from '@/files/pick';
import { SourceButtons } from '@/files/source-buttons';
import { Screen } from '@/ui/screen';
import { Text } from '@/ui/text';
import { colors } from '@/ui/theme';

export default function MyNewFileScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const [file, setFile] = useState<PickedFile | null>(null);
  return (
    <Screen back title="Add a report or photo">
      <Text color={colors.muted}>The doctors of the clinic can see what you add here.</Text>
      {file ? (
        <NewFileForm
          path={`/v1/me/people/${id}/files`}
          submitLabel="Send to the clinic"
          file={file}
          onChooseAgain={() => setFile(null)}
        />
      ) : (
        <SourceButtons onPicked={setFile} />
      )}
    </Screen>
  );
}
