// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import { useRouter } from 'expo-router';
import { Inbox } from 'lucide-react-native';
import { useRequests } from '@/api/queries';
import { List, Row } from '@/ui/list';

/** Tells the desk that someone in the app waits for an answer. Renders nothing when nobody does. */
export function RequestsNote() {
  const router = useRouter();
  const { data } = useRequests();
  if (!data || data.visits.length + data.people.length === 0) return null;
  const parts = [
    data.visits.length > 0 && `${data.visits.length} ${data.visits.length === 1 ? 'visit' : 'visits'} to confirm`,
    data.people.length > 0 && `${data.people.length} new ${data.people.length === 1 ? 'person' : 'people'} to check`,
  ];
  return (
    <List>
      <Row icon={Inbox} title="From the app" detail={parts.filter(Boolean).join(', ')} onPress={() => router.push('/requests')} />
    </List>
  );
}
