// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import { useRouter } from 'expo-router';
import { UserRoundSearch } from 'lucide-react-native';
import { useRecovery } from '@/api/queries';
import { List, Row } from '@/ui/list';

/** The way to the patients who dropped out, and how many there are to contact. */
export function RecoveryLink() {
  const router = useRouter();
  const count = useRecovery().data?.people.filter(({ standing }) => standing === 'to_contact').length;
  return (
    <List>
      <Row
        icon={UserRoundSearch}
        title="Bring patients back"
        {...(count !== undefined && {
          detail: count === 0 ? 'Nobody to contact now' : `${count} ${count === 1 ? 'patient' : 'patients'} to contact`,
        })}
        onPress={() => router.push('/recovery')}
      />
    </List>
  );
}
