// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import { useQueryClient } from '@tanstack/react-query';
import * as Notifications from 'expo-notifications';
import { type Href, useRouter } from 'expo-router';
import { useEffect } from 'react';
import { AppState } from 'react-native';
import { permissionStore } from './permission-store';
import { forgetNotifications } from './push';

// News also appears while the app is open, because it is rarely about the page being looked at.
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
});

/** Works while someone is signed in: keeps the clinic able to reach this phone, and opens what is tapped. */
export function PushNews() {
  const router = useRouter();
  const queries = useQueryClient();

  useEffect(() => {
    void permissionStore.check();
    const app = AppState.addEventListener('change', (state) => {
      if (state === 'active') void permissionStore.check();
    });
    return () => {
      app.remove();
      permissionStore.forget();
      void forgetNotifications();
    };
  }, []);

  useEffect(() => {
    const open = ({ notification }: Notifications.NotificationResponse) => {
      // Handled, so that it does not open again the next time the app starts.
      Notifications.clearLastNotificationResponse();
      const url = notification.request.content.data?.url;
      if (typeof url !== 'string' || !url.startsWith('/')) return;
      void queries.invalidateQueries();
      router.push(url as Href);
    };
    // The tap that started the app happened before anyone was listening.
    const first = Notifications.getLastNotificationResponse();
    if (first) open(first);
    const tapped = Notifications.addNotificationResponseReceivedListener(open);
    // The page underneath may show what has just changed.
    const arrived = Notifications.addNotificationReceivedListener(() => void queries.invalidateQueries());
    return () => {
      tapped.remove();
      arrived.remove();
    };
  }, [router, queries]);

  return null;
}
