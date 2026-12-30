// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import { ADULT_TEETH, BODY_AREAS, type ChartKind, MILK_TEETH } from '@clinic/shared';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Button } from '@/ui/button';
import { Choice } from '@/ui/choice';
import { Text } from '@/ui/text';
import { colors, radius, space } from '@/ui/theme';

interface SitePickerProps {
  chart: ChartKind;
  selected: readonly string[];
  onToggle: (site: string) => void;
  /** Places that already carry a lasting condition. */
  marked?: ReadonlySet<string>;
}

/** Marks places on the body, on the drawing the specialty uses. */
export function SitePicker({ chart, selected, onToggle, marked = new Set() }: SitePickerProps) {
  if (chart === 'none') return null;
  if (chart === 'teeth') return <Teeth selected={selected} onToggle={onToggle} marked={marked} />;
  return BODY_AREAS.map(({ label, sites }) => (
    <Choice
      key={label}
      multiple
      label={label}
      options={sites.map((site) => ({ value: site, label: marked.has(site) ? `${site} •` : site }))}
      selected={selected}
      onToggle={onToggle}
    />
  ));
}

function Teeth({ selected, onToggle, marked }: Required<Omit<SitePickerProps, 'chart'>>) {
  const [isMilk, setIsMilk] = useState(false);
  return (
    <View style={styles.wrap}>
      {(isMilk ? MILK_TEETH : ADULT_TEETH).map(({ label, sites }) => (
        <View key={label} style={styles.quarter}>
          <Text variant="caption" color={colors.muted}>{label}</Text>
          <View style={styles.row}>
            {sites.map((site) => {
              const on = selected.includes(site);
              return (
                <Pressable
                  key={site}
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked: on }}
                  accessibilityLabel={marked.has(site) ? `Tooth ${site}, has a condition` : `Tooth ${site}`}
                  onPress={() => onToggle(site)}
                  style={[styles.tooth, on && styles.on]}
                >
                  <Text variant="label" maxFontSizeMultiplier={1.2} color={on ? colors.onPrimary : colors.ink}>{site}</Text>
                  {marked.has(site) && <View style={styles.mark} />}
                </Pressable>
              );
            })}
          </View>
        </View>
      ))}
      <Button
        label={isMilk ? 'Show adult teeth' : 'Show milk teeth'}
        kind="quiet"
        compact
        onPress={() => setIsMilk(!isMilk)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: space.md, padding: space.md, borderRadius: radius.lg, backgroundColor: colors.surface },
  quarter: { gap: space.xs },
  row: { flexDirection: 'row', gap: space.xs },
  tooth: {
    flex: 1,
    height: 50,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.sm,
    backgroundColor: colors.raised,
  },
  on: { backgroundColor: colors.primary },
  mark: { position: 'absolute', bottom: 6, width: 6, height: 6, borderRadius: radius.pill, backgroundColor: colors.danger },
});
