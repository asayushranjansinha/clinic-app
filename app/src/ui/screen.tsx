// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import { useRouter } from 'expo-router';
import { ChevronLeft } from 'lucide-react-native';
import type { ReactElement, ReactNode } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  type RefreshControlProps,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ConnectionNote } from '@/offline/connection-note';
import { TAB_BAR_SPACE } from './tab-bar';
import { Text } from './text';
import { colors, PAGE_MARGIN, radius, space } from './theme';

interface ScreenProps {
  title: string;
  /** Continues the title in a softer color. */
  softTitle?: string;
  /** Sits above the title on a tab's page. */
  header?: ReactNode;
  /** A page opened from another one: a back button, and no tab bar to stay clear of. */
  back?: boolean;
  refreshControl?: ReactElement<RefreshControlProps>;
  children: ReactNode;
}

/** A scrolling page that keeps its content clear of the keyboard, the tab bar and the screen edges. */
export function Screen({ title, softTitle, header, back = false, refreshControl, children }: ScreenProps) {
  const insets = useSafeAreaInsets();
  const paddingBottom = insets.bottom + (back ? space.xl : TAB_BAR_SPACE + space.lg);
  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      // A little air between the field being typed in and the keyboard.
      keyboardVerticalOffset={space.lg}
      style={styles.page}
    >
      <ScrollView
        refreshControl={refreshControl}
        keyboardShouldPersistTaps="handled"
        // Number pads have no key to close them, so a downward drag does.
        keyboardDismissMode={Platform.OS === 'ios' ? 'interactive' : 'on-drag'}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={[styles.content, { paddingTop: insets.top + space.md, paddingBottom }]}
      >
        {header}
        {back ? <BackBar title={title} /> : <Heading title={title} softTitle={softTitle} />}
        <ConnectionNote />
        {children}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

function Heading({ title, softTitle }: { title: string; softTitle: string | undefined }) {
  return (
    <Text variant="title">
      {title}
      {softTitle && <Text variant="title" color={colors.soft}>{` ${softTitle}`}</Text>}
    </Text>
  );
}

function BackBar({ title }: { title: string }) {
  const router = useRouter();
  return (
    <View style={styles.bar}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Back"
        hitSlop={8}
        onPress={() => router.back()}
        style={({ pressed }) => [styles.back, pressed && styles.pressed]}
      >
        <ChevronLeft size={22} color={colors.ink} />
      </Pressable>
      <Text variant="heading" accessibilityRole="header" numberOfLines={1} style={styles.barTitle}>{title}</Text>
      <View style={styles.balance} />
    </View>
  );
}

const BACK_SIZE = 46;

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.canvas },
  content: { flexGrow: 1, paddingHorizontal: PAGE_MARGIN, gap: 20, width: '100%', maxWidth: 640, alignSelf: 'center' },
  bar: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  barTitle: { flex: 1, textAlign: 'center' },
  back: {
    width: BACK_SIZE,
    height: BACK_SIZE,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surface,
  },
  pressed: { opacity: 0.6 },
  /** As wide as the back button, so the title sits in the true center. */
  balance: { width: BACK_SIZE },
});
