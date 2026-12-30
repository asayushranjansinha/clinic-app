// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import { useNavigation, usePreventRemove } from 'expo-router';
import { Alert } from 'react-native';

/** Asks before leaving a page whose changes are not saved. */
export function useLeaveGuard(hasChanges: boolean): void {
  const navigation = useNavigation();
  usePreventRemove(hasChanges, ({ data }) =>
    Alert.alert('Leave without saving?', 'What you wrote here will be lost.', [
      { text: 'Keep writing', style: 'cancel' },
      { text: 'Leave', style: 'destructive', onPress: () => navigation.dispatch(data.action) },
    ]),
  );
}
