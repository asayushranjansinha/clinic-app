// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import { formatMoney, specialtyName } from '@clinic/shared';
import { useRouter } from 'expo-router';
import { Plus } from 'lucide-react-native';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useClinic, useServices } from '@/api/queries';
import type { PricedService } from '@/api/types';
import { Button } from '@/ui/button';
import { FilterBar } from '@/ui/choice';
import { Pending } from '@/ui/feedback';
import { List, Row } from '@/ui/list';
import { Screen } from '@/ui/screen';
import { Text } from '@/ui/text';
import { colors, space } from '@/ui/theme';

export default function ServicesScreen() {
  const router = useRouter();
  const clinic = useClinic();
  const services = useServices();
  const [picked, setPicked] = useState<string | null>(null);
  const specialties = clinic.data?.specialties ?? [];
  const specialty = picked ?? specialties[0];
  const shown = services.data?.filter((one) => one.specialty === specialty);
  const retry = () => void Promise.all([clinic.refetch(), services.refetch()]);
  return (
    <Screen back title="Services and prices">
      {specialty && shown ? (
        <>
          {specialties.length > 1 && (
            <FilterBar
              label="Specialty"
              options={specialties.map((value) => ({ value, label: specialtyName(value) }))}
              selected={specialty}
              onSelect={setPicked}
            />
          )}
          <Services services={shown.filter((one) => one.active)} />
          <Button
            label="Add a service"
            icon={Plus}
            onPress={() => router.push({ pathname: '/clinic/services/[id]', params: { id: 'new', specialty } })}
          />
          {shown.some((one) => !one.active) && (
            <View style={styles.section}>
              <Text variant="heading">No longer offered</Text>
              <Services services={shown.filter((one) => !one.active)} />
            </View>
          )}
        </>
      ) : (
        <Pending error={clinic.error ?? services.error} onRetry={retry} />
      )}
    </Screen>
  );
}

function Services({ services }: { services: PricedService[] }) {
  const router = useRouter();
  if (services.length === 0) return <Text color={colors.muted}>Nothing here yet.</Text>;
  return (
    <List>
      {services.map(({ id, title, price, sessions }) => (
        <Row
          key={id}
          title={title}
          detail={sessions === 1 ? 'One visit' : `${sessions} visits`}
          trailing={<Text variant="label">{formatMoney(price)}</Text>}
          onPress={() => router.push({ pathname: '/clinic/services/[id]', params: { id } })}
        />
      ))}
    </List>
  );
}

const styles = StyleSheet.create({ section: { gap: space.md } });
