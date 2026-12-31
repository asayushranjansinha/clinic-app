// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import Constants from 'expo-constants';
import * as Device from 'expo-device';
import * as Notifications from 'expo-notifications';
import { sessionStore } from '@/session/session-store';

/**
 * - on: news appears on this phone.
 * - ask: nobody has been asked yet.
 * - off: the person said no, and can only change that in the phone's settings.
 */
export type PushPermission = 'on' | 'ask' | 'off';

/** The clinic's server shows notifications on the simulator by itself, which needs no real address. */
const SIMULATOR_TOKEN = 'ExponentPushToken[simulator]';

const usesSimulator = __DEV__ && !Device.isDevice;
const projectId: string | undefined = Constants.expoConfig?.extra?.eas?.projectId;

/** A build that is not connected to Expo works without notifications, and must not offer them. */
export const canNotify = usesSimulator || projectId !== undefined;

export async function readPermission(): Promise<PushPermission> {
  return describe(await Notifications.getPermissionsAsync());
}

export async function askPermission(): Promise<PushPermission> {
  return describe(await Notifications.requestPermissionsAsync());
}

function describe({ granted, canAskAgain, status }: Notifications.NotificationPermissionsStatus): PushPermission {
  if (granted) return 'on';
  return status === Notifications.PermissionStatus.UNDETERMINED && canAskAgain ? 'ask' : 'off';
}

/** Tells the clinic where to reach this phone, or that it no longer can. */
export async function registerPhone(permission: PushPermission): Promise<void> {
  const token = permission === 'on' ? await findToken() : null;
  await sessionStore.call('/v1/devices/push-token', { method: 'POST', body: { token } });
}

async function findToken(): Promise<string | null> {
  if (usesSimulator) return SIMULATOR_TOKEN;
  if (!projectId) return null;
  return (await Notifications.getExpoPushTokenAsync({ projectId })).data;
}

/** The next person on this phone must not see, or open, what was meant for the last one. */
export async function forgetNotifications(): Promise<void> {
  Notifications.clearLastNotificationResponse();
  await Notifications.dismissAllNotificationsAsync();
}
