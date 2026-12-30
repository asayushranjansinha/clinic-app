// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import { can } from '@clinic/shared';
import { Tabs } from 'expo-router/js-tabs';
import { History, House, type LucideIcon, UserRound, UsersRound } from 'lucide-react-native';
import type { ColorValue } from 'react-native';
import { useActiveUser } from '@/session/use-session';
import { TabBar } from '@/ui/tab-bar';
import { colors } from '@/ui/theme';

/** The main pages. Each person gets only the tabs their role allows, and none before signing in and accepting the terms. */
export default function TabsLayout() {
  const user = useActiveUser();
  return (
    <Tabs
      tabBar={(props) => (user ? <TabBar {...props} /> : null)}
      screenOptions={{ headerShown: false, sceneStyle: { backgroundColor: colors.canvas } }}
    >
      <Tabs.Screen name="index" options={{ title: 'Home', tabBarIcon: tabIcon(House) }} />
      <Tabs.Protected guard={user !== null && can(user, 'staff.manage')}>
        <Tabs.Screen name="team" options={{ title: 'Team', tabBarIcon: tabIcon(UsersRound) }} />
      </Tabs.Protected>
      <Tabs.Protected guard={user !== null && can(user, 'audit.view')}>
        <Tabs.Screen name="activity" options={{ title: 'Activity', tabBarIcon: tabIcon(History) }} />
      </Tabs.Protected>
      <Tabs.Protected guard={user !== null}>
        <Tabs.Screen name="account" options={{ title: 'Profile', tabBarIcon: tabIcon(UserRound) }} />
      </Tabs.Protected>
    </Tabs>
  );
}

function tabIcon(Icon: LucideIcon) {
  return function TabIcon({ color, size }: { color: ColorValue; size: number }) {
    return <Icon color={color as string} size={size} strokeWidth={1.75} />;
  };
}
