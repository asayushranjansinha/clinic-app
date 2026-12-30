// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { usePatient } from '@/api/queries';
import { NewFileForm } from '@/files/new-file-form';
import type { PickedFile } from '@/files/pick';
import { SourceButtons } from '@/files/source-buttons';
import { Screen } from '@/ui/screen';
import { Text } from '@/ui/text';
import { colors } from '@/ui/theme';

export default function NewFileScreen() {
  const { id, visitId } = useLocalSearchParams<{ id: string; visitId?: string }>();
  const { data } = usePatient(id);
  const [file, setFile] = useState<PickedFile | null>(null);
  return (
    <Screen back title="Add a file">
      {data && <Text color={colors.muted}>{`For ${data.patient.fullName}. Only doctors see it until you share it.`}</Text>}
      {file ? (
        <NewFileForm
          path={`/v1/patients/${id}/files`}
          {...(visitId && { fields: { visitId } })}
          submitLabel="Add to the record"
          file={file}
          onChooseAgain={() => setFile(null)}
        />
      ) : (
        <SourceButtons onPicked={setFile} />
      )}
    </Screen>
  );
}
