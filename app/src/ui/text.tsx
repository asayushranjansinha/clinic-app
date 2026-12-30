// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import { StyleSheet, Text as NativeText, type TextProps as NativeTextProps } from 'react-native';
import { colors, fonts } from './theme';

type Variant = 'display' | 'title' | 'heading' | 'body' | 'label' | 'caption';

export interface TextProps extends NativeTextProps {
  variant?: Variant;
  color?: string;
}

export function Text({ variant = 'body', color = colors.ink, style, ...rest }: TextProps) {
  const isHeading = variant === 'display' || variant === 'title';
  return (
    <NativeText
      accessibilityRole={isHeading ? 'header' : undefined}
      maxFontSizeMultiplier={isHeading ? 1.4 : 2}
      style={[styles[variant], { color }, style]}
      {...rest}
    />
  );
}

const styles = StyleSheet.create({
  display: { fontFamily: fonts.medium, fontSize: 36, lineHeight: 43, letterSpacing: -1.2 },
  title: { fontFamily: fonts.medium, fontSize: 28, lineHeight: 35, letterSpacing: -0.8 },
  heading: { fontFamily: fonts.strong, fontSize: 18, lineHeight: 24, letterSpacing: -0.2 },
  body: { fontFamily: fonts.body, fontSize: 16, lineHeight: 23 },
  label: { fontFamily: fonts.strong, fontSize: 15, lineHeight: 20 },
  caption: { fontFamily: fonts.medium, fontSize: 13, lineHeight: 18 },
});
