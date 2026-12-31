// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import type { ReactNode } from 'react';
import { Image, KeyboardAvoidingView, Platform, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useClinicName, useLogo } from '@/api/queries';
import { ReachingNote } from '@/offline/reaching-note';
import { Text } from '@/ui/text';
import { colors, radius, space } from '@/ui/theme';

interface SignInFrameProps {
  heading: string;
  softHeading: string;
  children: ReactNode;
  footer: ReactNode;
}

/** The clinic's name, a large two-tone heading and the form, straight on the page. */
export function SignInFrame({ heading, softHeading, children, footer }: SignInFrameProps) {
  const { data: logo } = useLogo();
  const clinicName = useClinicName();
  const insets = useSafeAreaInsets();
  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={styles.page}>
      <ScrollView
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        contentContainerStyle={[
          styles.content,
          { paddingTop: insets.top + space.lg, paddingBottom: insets.bottom + space.lg },
        ]}
      >
        <View style={styles.clinic}>
          {logo ? <Image source={{ uri: logo }} resizeMode="contain" style={styles.logo} /> : <View style={styles.dot} />}
          <Text variant="label">{clinicName}</Text>
        </View>
        <Text variant="display">
          {heading}
          <Text variant="display" color={colors.soft}>{`\n${softHeading}`}</Text>
        </Text>
        <View style={styles.form}>
          <ReachingNote />
          {children}
        </View>
        <View style={styles.footer}>{footer}</View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.canvas },
  content: { flexGrow: 1, paddingHorizontal: 20, gap: space.xl, width: '100%', maxWidth: 480, alignSelf: 'center' },
  clinic: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: space.sm,
    borderRadius: radius.pill,
    paddingHorizontal: space.lg,
    paddingVertical: 10,
    backgroundColor: colors.surface,
  },
  logo: { width: 28, height: 28 },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.primary },
  form: { gap: space.lg, marginTop: space.sm },
  footer: { marginTop: 'auto' },
});
