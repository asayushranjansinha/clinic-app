// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import { useMutation } from '@tanstack/react-query';
import { UserRoundX } from 'lucide-react-native';
import { Alert } from 'react-native';
import { useSendOnce } from '@/api/use-send-once';
import { ErrorNote } from '@/ui/feedback';
import { List, Row } from '@/ui/list';
import { sessionStore } from './session-store';

/** Lets a patient end their login for good. */
export function DeleteLogin() {
  const send = useSendOnce('/v1/me/operations');
  const remove = useMutation({
    mutationFn: async () => {
      await send('delete_login', {});
      await sessionStore.signOut();
    },
  });
  const confirm = () =>
    Alert.alert(
      'Delete your login?',
      'You are signed out everywhere, and visits the clinic has not confirmed are cancelled. The clinic keeps its medical records and confirmed visits. This cannot be undone.',
      [
        { text: 'Keep my login', style: 'cancel' },
        { text: 'Delete', style: 'destructive', onPress: () => remove.mutate() },
      ],
    );
  return (
    <>
      <List>
        <Row
          icon={UserRoundX}
          tone="danger"
          title={remove.isPending ? 'Deleting your login' : 'Delete my login'}
          disabled={remove.isPending}
          onPress={confirm}
        />
      </List>
      <ErrorNote error={remove.error} />
    </>
  );
}
