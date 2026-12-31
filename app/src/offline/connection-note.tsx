// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import { usePathname, useRouter } from 'expo-router';
import { CircleAlert, CloudOff, CloudUpload } from 'lucide-react-native';
import type { ReactElement } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Text } from '@/ui/text';
import { colors, radius, space } from '@/ui/theme';
import { useIsOnline, useReach, useUnsent } from './use-offline';

/** Says when information may be old, and what has not reached the clinic yet. Renders nothing otherwise. */
export function ConnectionNote() {
  const router = useRouter();
  const isOnline = useIsOnline();
  const reach = useReach();
  const unsent = useUnsent();
  const refused = unsent.filter(({ problem }) => problem !== null).length;
  const waiting = unsent.length - refused;
  // That page says all of this in full.
  if (usePathname() === '/unsent') return null;

  if (refused > 0) {
    const words = refused === 1 ? '1 change needs your attention' : `${refused} changes need your attention`;
    return <Note icon={<CircleAlert size={18} color={colors.danger} />} words={words} isProblem onPress={() => router.push('/unsent')} />;
  }
  if (!isOnline) {
    const cause = reach === 'noInternet' ? 'No internet.' : 'Connecting to the clinic.';
    const words = `${cause} ${waiting === 0 ? 'Showing saved information.' : `${count(waiting)} saved on this phone.`}`;
    return <Note icon={<CloudOff size={18} color={colors.ink} />} words={words} {...(waiting > 0 && { onPress: () => router.push('/unsent') })} />;
  }
  if (waiting > 0) return <Note icon={<CloudUpload size={18} color={colors.ink} />} words={`Sending ${count(waiting)}`} />;
  return null;
}

const count = (changes: number) => (changes === 1 ? '1 change' : `${changes} changes`);

interface NoteProps {
  icon: ReactElement;
  words: string;
  isProblem?: boolean;
  onPress?: () => void;
}

/** A line about the connection, in the same place and shape everywhere. */
export function Note({ icon, words, isProblem = false, onPress }: NoteProps) {
  const ink = isProblem ? colors.danger : colors.ink;
  const content = (
    <>
      {icon}
      <Text variant="caption" color={ink} style={styles.words}>{words}</Text>
      {onPress && <Text variant="caption" color={ink} style={styles.see}>See</Text>}
    </>
  );
  const style = [styles.note, isProblem && styles.problem];
  if (!onPress) return <View accessibilityLiveRegion="polite" style={style}>{content}</View>;
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => [style, pressed && styles.pressed]}
    >
      {content}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  note: {
    minHeight: 46,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    paddingHorizontal: space.lg,
    paddingVertical: space.sm,
    borderRadius: radius.md,
    backgroundColor: colors.label,
  },
  problem: { backgroundColor: colors.dangerSoft },
  words: { flex: 1 },
  see: { textDecorationLine: 'underline' },
  pressed: { opacity: 0.6 },
});
