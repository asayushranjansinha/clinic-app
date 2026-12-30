// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import { useRouter } from 'expo-router';
import { Files, Paperclip } from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';
import type { PatientFile } from '@/api/types';
import { usePermissions } from '@/session/use-session';
import { Button } from '@/ui/button';
import { List, Row } from '@/ui/list';
import { Text } from '@/ui/text';
import { colors, space } from '@/ui/theme';
import { FileRow } from './file-row';

/** How many show before the rest move to a page of their own. */
const SHOWN = 3;

interface PatientFilesProps {
  patientId: string;
  /** Narrows the list down to one visit, and adds new files to it. */
  visitId?: string;
  /** All files of the patient, the newest first. */
  files: readonly PatientFile[];
  today: string;
  canAdd: boolean;
}

export function PatientFiles({ patientId, visitId, files, today, canAdd }: PatientFilesProps) {
  const router = useRouter();
  const may = usePermissions();
  const listed = visitId ? files.filter((file) => file.visitId === visitId) : files;
  const shown = visitId ? listed : listed.slice(0, SHOWN);
  return (
    <View style={styles.section}>
      <Text variant="heading">Files</Text>
      {listed.length === 0 ? (
        <Text color={colors.muted}>{visitId ? 'None for this visit.' : 'None yet.'}</Text>
      ) : (
        <List>
          {shown.map((file) => (
            <FileRow key={file.id} patientId={patientId} file={file} today={today} />
          ))}
          {shown.length < listed.length && (
            <Row
              icon={Files}
              title={`See all ${listed.length} files`}
              onPress={() => router.push({ pathname: '/patients/[id]/files', params: { id: patientId } })}
            />
          )}
        </List>
      )}
      {canAdd && may('clinical.write') && (
        <Button
          label="Add a file"
          kind="soft"
          icon={Paperclip}
          onPress={() =>
            router.push({ pathname: '/patients/[id]/files/new', params: { id: patientId, ...(visitId && { visitId }) } })
          }
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({ section: { gap: space.md } });
