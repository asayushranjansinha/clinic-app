// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import '@/polyfills';
import { PlusJakartaSans_400Regular } from '@expo-google-fonts/plus-jakarta-sans/400Regular';
import { PlusJakartaSans_500Medium } from '@expo-google-fonts/plus-jakarta-sans/500Medium';
import { PlusJakartaSans_600SemiBold } from '@expo-google-fonts/plus-jakarta-sans/600SemiBold';
import { QueryClientProvider } from '@tanstack/react-query';
import { useFonts } from 'expo-font';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { queryClient } from '@/api/query-client';
import { forgetTemporaryFiles } from '@/files/temporary';
import { PushNews } from '@/notifications/push-news';
import { ConnectionWatch } from '@/offline/connection-watch';
import { Sync } from '@/offline/sync';
import { AppLock } from '@/session/app-lock';
import { sessionStore } from '@/session/session-store';
import { useIsActive, useIsPatient, usePermissions, useSessionState } from '@/session/use-session';
import { colors } from '@/ui/theme';

void SplashScreen.preventAutoHideAsync();

export default function RootLayout() {
  const [fontsReady, fontError] = useFonts({
    PlusJakartaSans_400Regular,
    PlusJakartaSans_500Medium,
    PlusJakartaSans_600SemiBold,
  });
  const state = useSessionState();
  const may = usePermissions();
  const isPatient = useIsPatient();
  const isActive = useIsActive();
  const ready = (fontsReady || fontError !== null) && state.status !== 'loading';

  useEffect(() => void sessionStore.restore(), []);
  useEffect(() => {
    if (ready) SplashScreen.hide();
  }, [ready]);
  useEffect(() => {
    // The next person on this phone must never see the last one's data.
    if (state.status === 'signedOut') queryClient.clear();
    // Also at every start, for a file that was open or being shared when the app was closed.
    if (state.status !== 'signedIn') forgetTemporaryFiles();
  }, [state.status]);

  if (!ready) return null;
  const isStaff = state.status === 'signedIn' && state.session.audience === 'staff';
  return (
    <QueryClientProvider client={queryClient}>
      <StatusBar style="dark" />
      <ConnectionWatch />
      {state.status === 'signedIn' && <Sync key={state.session.user.id} />}
      <AppLock enabled={isStaff}>
        <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.canvas } }}>
          <Stack.Screen name="(tabs)" />
          <Stack.Screen name="legal/[kind]" />
          <Stack.Protected guard={state.status === 'signedOut'}>
            <Stack.Screen name="staff-sign-in" />
          </Stack.Protected>
          <Stack.Protected guard={isPatient}>
            <Stack.Screen name="my/book" />
            <Stack.Screen name="my/visits/[id]/index" />
            <Stack.Screen name="my/visits/[id]/move" />
            <Stack.Screen name="my/people/new" />
            <Stack.Screen name="my/people/[id]/index" />
            <Stack.Screen name="my/people/[id]/edit" />
            <Stack.Screen name="my/people/[id]/care/index" />
            <Stack.Screen name="my/people/[id]/care/[visitId]" />
            <Stack.Screen name="my/people/[id]/treatments/[treatmentId]" />
            <Stack.Screen name="my/people/[id]/prescriptions/[prescriptionId]" />
            <Stack.Screen name="my/people/[id]/money/index" />
            <Stack.Screen name="my/people/[id]/money/pay" />
            <Stack.Screen name="my/people/[id]/money/[billId]" />
            <Stack.Screen name="my/people/[id]/files/index" />
            <Stack.Screen name="my/people/[id]/files/new" />
            <Stack.Screen name="my/people/[id]/files/[fileId]" />
            <Stack.Screen name="my/people/[id]/history" />
          </Stack.Protected>
          <Stack.Protected guard={may('patients.manage')}>
            <Stack.Screen name="requests" />
            <Stack.Screen name="patients/[id]/access" />
            <Stack.Screen name="patients/new" />
            <Stack.Screen name="patients/[id]/index" />
            <Stack.Screen name="patients/[id]/edit" />
          </Stack.Protected>
          <Stack.Protected guard={may('clinical.read')}>
            <Stack.Screen name="patients/[id]/history" />
            <Stack.Screen name="patients/[id]/chart" />
            <Stack.Screen name="patients/[id]/readings/[name]" />
            <Stack.Screen name="patients/[id]/treatments/new" />
            <Stack.Screen name="patients/[id]/treatments/[treatmentId]" />
            <Stack.Screen name="patients/[id]/visits/write" />
            <Stack.Screen name="patients/[id]/visits/[visitId]/index" />
            <Stack.Screen name="patients/[id]/visits/[visitId]/prescription" />
            <Stack.Screen name="patients/[id]/files/index" />
            <Stack.Screen name="patients/[id]/files/new" />
            <Stack.Screen name="patients/[id]/files/[fileId]" />
          </Stack.Protected>
          <Stack.Protected guard={may('schedule.manage')}>
            <Stack.Screen name="unsent" />
            <Stack.Screen name="appointments/new" />
            <Stack.Screen name="appointments/[id]/index" />
            <Stack.Screen name="appointments/[id]/move" />
            <Stack.Screen name="doctors/[id]/index" />
            <Stack.Screen name="doctors/[id]/hours" />
            <Stack.Screen name="doctors/[id]/time-off" />
          </Stack.Protected>
          <Stack.Protected guard={may('staff.manage')}>
            <Stack.Screen name="team/[id]" />
          </Stack.Protected>
          <Stack.Protected guard={may('payments.take')}>
            <Stack.Screen name="patients/[id]/money/index" />
            <Stack.Screen name="patients/[id]/money/pay" />
            <Stack.Screen name="patients/[id]/money/bills/new" />
            <Stack.Screen name="patients/[id]/money/bills/[billId]" />
            <Stack.Screen name="patients/[id]/money/receipts/[receiptId]" />
          </Stack.Protected>
          <Stack.Protected guard={may('payments.adjust')}>
            <Stack.Screen name="patients/[id]/money/give-back" />
          </Stack.Protected>
          <Stack.Protected guard={may('cash.close')}>
            <Stack.Screen name="money/cash" />
          </Stack.Protected>
          <Stack.Protected guard={may('reports.view')}>
            <Stack.Screen name="money/day" />
          </Stack.Protected>
          <Stack.Protected guard={may('recovery.view')}>
            <Stack.Screen name="recovery" />
            <Stack.Screen name="patients/[id]/follow-up" />
          </Stack.Protected>
          <Stack.Protected guard={may('settings.manage')}>
            <Stack.Screen name="clinic/index" />
            <Stack.Screen name="clinic/details" />
            <Stack.Screen name="clinic/logo" />
            <Stack.Screen name="clinic/specialties" />
            <Stack.Screen name="clinic/services/index" />
            <Stack.Screen name="clinic/services/[id]" />
          </Stack.Protected>
          <Stack.Protected guard={may('audit.view')}>
            <Stack.Screen name="activity" />
          </Stack.Protected>
        </Stack>
        {state.status === 'signedIn' && isActive && <PushNews key={state.session.deviceId} />}
      </AppLock>
    </QueryClientProvider>
  );
}
