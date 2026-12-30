// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import { useQuery } from '@tanstack/react-query';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Paperclip } from 'lucide-react-native';
import { KIND_ICONS, nameFile } from '@/files/describe';
import { myFiles } from '@/my/queries';
import { phoneClock } from '@/offline/phone-clock';
import { Button } from '@/ui/button';
import { Pending } from '@/ui/feedback';
import { formatDate } from '@/ui/format';
import { List, Row } from '@/ui/list';
import { Screen } from '@/ui/screen';
import { Text } from '@/ui/text';
import { colors } from '@/ui/theme';

/** Reports and photos the clinic shared, together with those the patient added. */
export default function MyFilesScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { data: files, error, refetch } = useQuery(myFiles(id));
  const { today } = phoneClock();
  return (
    <Screen back title="Reports and photos" onRefresh={refetch}>
      {!files && <Pending error={error} onRetry={() => void refetch()} />}
      {files?.length === 0 && (
        <Text color={colors.muted}>
          Nothing here yet. Add old reports or prescriptions, so the doctor can read them before the visit.
        </Text>
      )}
      {files && files.length > 0 && (
        <List>
          {files.map((file) => (
            <Row
              key={file.id}
              icon={KIND_ICONS[file.kind]}
              title={nameFile(file)}
              detail={`${file.mine ? 'Added by you' : 'From the clinic'}, ${formatDate(file.addedOn, today)}`}
              onPress={() => router.push({ pathname: '/my/people/[id]/files/[fileId]', params: { id, fileId: file.id } })}
            />
          ))}
        </List>
      )}
      {files && (
        <Button
          label="Add a report or photo"
          icon={Paperclip}
          onPress={() => router.push({ pathname: '/my/people/[id]/files/new', params: { id } })}
        />
      )}
    </Screen>
  );
}
