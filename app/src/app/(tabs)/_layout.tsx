// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import { Tabs } from 'expo-router/js-tabs';
import { CalendarDays, ContactRound, House, type LucideIcon, UserRound, UsersRound } from 'lucide-react-native';
import type { ColorValue } from 'react-native';
import { useIsActive, useIsPatient, usePermissions } from '@/session/use-session';
import { TabBar } from '@/ui/tab-bar';
import { colors } from '@/ui/theme';

/** The main pages. Each person gets only the tabs their role allows, and none before signing in and accepting the terms. */
export default function TabsLayout() {
  const isActive = useIsActive();
  const may = usePermissions();
  const isPatient = useIsPatient();
  return (
    <Tabs
      tabBar={(props) => (isActive ? <TabBar {...props} /> : null)}
      screenOptions={{ headerShown: false, sceneStyle: { backgroundColor: colors.canvas } }}
    >
      <Tabs.Screen name="index" options={{ title: 'Home', tabBarIcon: tabIcon(House) }} />
      <Tabs.Protected guard={isPatient}>
        <Tabs.Screen name="my-visits" options={{ title: 'Visits', tabBarIcon: tabIcon(CalendarDays) }} />
        <Tabs.Screen name="family" options={{ title: 'Family', tabBarIcon: tabIcon(UsersRound) }} />
      </Tabs.Protected>
      <Tabs.Protected guard={may('schedule.manage')}>
        <Tabs.Screen name="schedule" options={{ title: 'Visits', tabBarIcon: tabIcon(CalendarDays) }} />
      </Tabs.Protected>
      <Tabs.Protected guard={may('patients.manage')}>
        <Tabs.Screen name="patients" options={{ title: 'Patients', tabBarIcon: tabIcon(ContactRound) }} />
      </Tabs.Protected>
      <Tabs.Protected guard={may('staff.manage')}>
        <Tabs.Screen name="team" options={{ title: 'Team', tabBarIcon: tabIcon(UsersRound) }} />
      </Tabs.Protected>
      <Tabs.Protected guard={isActive}>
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
