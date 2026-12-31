// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import { Bell } from 'lucide-react-native';
import { Linking } from 'react-native';
import { List, Row } from '@/ui/list';
import { permissionStore, usePushPermission } from './permission-store';

/** Offers notifications on the home page, until the person has said yes or no. */
export function TurnOnNotifications({ detail }: { detail: string }) {
  if (usePushPermission() !== 'ask') return null;
  return (
    <List>
      <Row icon={Bell} title="Turn on notifications" detail={detail} onPress={() => void permissionStore.ask()} />
    </List>
  );
}

/** Shows on the profile whether notifications are on, and leads to where that can be changed. */
export function NotificationsRow() {
  const permission = usePushPermission();
  if (!permission) return null;
  const change = () => (permission === 'ask' ? permissionStore.ask() : Linking.openSettings());
  return (
    <Row
      icon={Bell}
      title="Notifications"
      detail={permission === 'on' ? 'On' : permission === 'ask' ? 'Tap to turn on' : 'Off. Tap to open your phone’s settings'}
      onPress={() => void change()}
    />
  );
}
