// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import * as LocalAuthentication from 'expo-local-authentication';
import { Lock } from 'lucide-react-native';
import { type ReactNode, useCallback, useEffect, useRef, useState } from 'react';
import { AppState, Keyboard, StyleSheet, View } from 'react-native';
import { brand } from '@/brand';
import { Button } from '@/ui/button';
import { Text } from '@/ui/text';
import { colors, space } from '@/ui/theme';
import { sessionStore } from './session-store';

/** Long enough to answer a call or copy a number, short enough for a phone left on a desk. */
const AWAY_MS = 60_000;

/**
 * Keeps patient records private on a phone someone else picks up. Asks for a face,
 * fingerprint or the phone's passcode when the app opens and after time away, and hides
 * the page in the app switcher. What was being typed stays underneath.
 */
export function AppLock({ enabled, children }: { enabled: boolean; children: ReactNode }) {
  // Someone who just typed their password has nothing more to prove.
  const [locked, setLocked] = useState(() => enabled && !sessionStore.signedInNow);
  const [isActive, setActive] = useState(() => AppState.currentState === 'active');
  const leftAt = useRef<number | null>(null);
  const asking = useRef(false);

  const ask = useCallback(async () => {
    if (asking.current) return;
    asking.current = true;
    try {
      // A phone without a passcode has nothing to ask for.
      const level = await LocalAuthentication.getEnrolledLevelAsync();
      const isOpen =
        level === LocalAuthentication.SecurityLevel.NONE ||
        (await LocalAuthentication.authenticateAsync({ promptMessage: `Open ${brand.clinicName}` })).success;
      if (isOpen) setLocked(false);
    } finally {
      asking.current = false;
    }
  }, []);

  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => {
      setActive(state === 'active');
      if (state === 'background') leftAt.current ??= Date.now();
      if (state !== 'active') return;
      if (enabled && leftAt.current !== null && Date.now() - leftAt.current > AWAY_MS) setLocked(true);
      leftAt.current = null;
    });
    return () => subscription.remove();
  }, [enabled]);

  useEffect(() => {
    // Signing out leaves nothing to protect, and the next person proves themselves by signing in.
    if (!enabled) setLocked(false);
  }, [enabled]);

  useEffect(() => {
    if (!locked || !enabled) return;
    Keyboard.dismiss();
    void ask();
  }, [locked, enabled, ask]);

  const hidden = enabled && (locked || !isActive);
  return (
    <View style={styles.fill}>
      <View
        style={styles.fill}
        accessibilityElementsHidden={hidden}
        importantForAccessibility={hidden ? 'no-hide-descendants' : 'auto'}
      >
        {children}
      </View>
      {hidden && (
        <View accessibilityViewIsModal style={[StyleSheet.absoluteFill, styles.cover]}>
          <Lock size={28} color={colors.ink} strokeWidth={1.75} />
          <Text variant="title">{brand.clinicName}</Text>
          {locked && <Button label="Unlock" onPress={() => void ask()} />}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  cover: { alignItems: 'center', justifyContent: 'center', gap: space.lg, backgroundColor: colors.canvas },
});
