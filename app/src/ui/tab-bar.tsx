// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import type { BottomTabBarProps } from 'expo-router/js-tabs';
import { Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Text } from './text';
import { colors, radius, space } from './theme';

const HEIGHT = 66;

/** Room a tab's page leaves at its end, so the floating bar never covers the last item. */
export const TAB_BAR_SPACE = HEIGHT + space.xl;

/** A dark pill floating over the page. Only the open tab spells out its name. */
export function TabBar({ state, descriptors, emitter, navigateToTab }: BottomTabBarProps) {
  const insets = useSafeAreaInsets();
  return (
    <View pointerEvents="box-none" style={[styles.float, { bottom: Math.max(insets.bottom, space.lg) }]}>
      <View accessibilityRole="tablist" style={styles.bar}>
        {state.routes.map((route, index) => {
          const options = descriptors[route.key]?.options;
          const label = options?.title ?? route.name;
          const open = state.index === index;
          const color = open ? colors.ink : colors.onPrimary;
          const press = () => {
            const event = emitter.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
            if (!open && !event.defaultPrevented) navigateToTab(route.key);
          };
          return (
            <Pressable
              key={route.key}
              accessibilityRole="tab"
              accessibilityLabel={label}
              accessibilityState={{ selected: open }}
              onPress={press}
              style={[styles.tab, open && styles.open]}
            >
              {options?.tabBarIcon?.({ focused: open, color, size: 22 })}
              {open && <Text variant="label" maxFontSizeMultiplier={1.2} numberOfLines={1}>{label}</Text>}
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  float: { position: 'absolute', left: 20, right: 20, alignItems: 'center' },
  bar: {
    width: '100%',
    maxWidth: 440,
    height: HEIGHT,
    flexDirection: 'row',
    padding: 7,
    borderRadius: radius.pill,
    backgroundColor: colors.primary,
  },
  tab: { flex: 1, flexDirection: 'row', gap: space.sm, alignItems: 'center', justifyContent: 'center' },
  open: { flex: 1.9, borderRadius: radius.pill, backgroundColor: colors.raised },
});
