// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import { formatPhone } from '@clinic/shared';
import { MapPin, Phone } from 'lucide-react-native';
import type { ReactNode } from 'react';
import { Linking, StyleSheet, View } from 'react-native';
import { useClinic } from '@/api/queries';
import { Button } from '@/ui/button';
import { HeroCard } from '@/ui/card';
import { Text } from '@/ui/text';
import { colors, radius, space } from '@/ui/theme';

interface ClinicCardProps {
  label: string;
  title: string;
  detail: string;
  /** Sits in the card's top corner. */
  chip?: ReactNode;
  /** Offers to call the clinic, which only patients need. */
  canCall?: boolean;
}

/** The main card on a home page, with the clinic's address. */
export function ClinicCard({ label, title, detail, chip, canCall = false }: ClinicCardProps) {
  const { data: clinic } = useClinic();
  return (
    <HeroCard>
      <View style={styles.top}>
        <Text variant="caption" color={colors.onPrimaryMuted} style={styles.label}>{label}</Text>
        {chip}
      </View>
      <View style={styles.words}>
        <Text variant="title" color={colors.onPrimary}>{title}</Text>
        <Text color={colors.onPrimaryMuted}>{detail}</Text>
      </View>
      {clinic && (
        <>
          {clinic.address !== '' && (
            <View style={styles.panel}>
              <MapPin size={18} color={colors.highlight} />
              <Text variant="caption" color={colors.onPrimary} style={styles.address}>{clinic.address}</Text>
            </View>
          )}
          {canCall && (
            <Button
              compact
              kind="accent"
              icon={Phone}
              label={`Call ${formatPhone(clinic.phone)}`}
              onPress={() => void Linking.openURL(`tel:${clinic.phone}`)}
            />
          )}
        </>
      )}
    </HeroCard>
  );
}

const styles = StyleSheet.create({
  top: { minHeight: 30, flexDirection: 'row', alignItems: 'center', gap: space.md },
  label: { flex: 1 },
  words: { gap: space.xs },
  panel: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    borderRadius: radius.pill,
    paddingHorizontal: space.lg,
    paddingVertical: space.md,
    backgroundColor: colors.onPrimaryPanel,
  },
  address: { flex: 1 },
});
