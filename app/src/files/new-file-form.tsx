// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import { MAX_FILE_MB } from '@clinic/shared';
import { useRouter } from 'expo-router';
import { FileText } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { Image, StyleSheet } from 'react-native';
import { Button } from '@/ui/button';
import { ErrorNote } from '@/ui/feedback';
import { List, Row } from '@/ui/list';
import { colors, radius } from '@/ui/theme';
import { useLeaveGuard } from '@/ui/use-leave-guard';
import { type FileDraft, FileFields } from './file-fields';
import { discard, type PickedFile } from './pick';
import { useUpload } from './use-upload';

interface NewFileFormProps {
  /** The address that takes the file. */
  path: string;
  /** Sent along with the file, such as the visit it belongs to. */
  fields?: Record<string, string>;
  submitLabel: string;
  file: PickedFile;
  onChooseAgain: () => void;
}

/** What the chosen file is, before it goes into the patient's record. */
export function NewFileForm({ path, fields, submitLabel, file, onChooseAgain }: NewFileFormProps) {
  const router = useRouter();
  const [draft, setDraft] = useState<FileDraft>({ kind: file.isPhoto ? 'photo' : 'report', title: '' });
  const upload = useUpload(path, MAX_FILE_MB);
  useLeaveGuard(!upload.isSuccess);
  useEffect(() => () => discard(file), [file]);
  useEffect(() => {
    if (upload.isSuccess) router.back();
  }, [upload.isSuccess, router]);

  const save = () => upload.mutate({ file, fields: { ...draft, ...fields } });
  return (
    <>
      {file.isPhoto ? (
        <Image source={{ uri: file.uri }} accessibilityLabel="The chosen photo" resizeMode="contain" style={styles.photo} />
      ) : (
        <List>
          <Row icon={FileText} title={file.name ?? 'PDF'} />
        </List>
      )}
      <FileFields draft={draft} onChange={setDraft} />
      <ErrorNote error={upload.error} />
      <Button label={submitLabel} busy={upload.isPending} onPress={save} />
      <Button label="Choose something else" kind="quiet" disabled={upload.isPending} onPress={onChooseAgain} />
    </>
  );
}

const styles = StyleSheet.create({
  photo: { width: '100%', height: 280, borderRadius: radius.lg, backgroundColor: colors.surface },
});
