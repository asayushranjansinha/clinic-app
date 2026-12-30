// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import { useLocalSearchParams } from 'expo-router';
import { useServices } from '@/api/queries';
import { ServiceForm } from '@/settings/service-form';
import { Pending } from '@/ui/feedback';
import { Screen } from '@/ui/screen';
import { Text } from '@/ui/text';

/** One service on the price list. The id "new" adds one to the given specialty. */
export default function ServiceScreen() {
  const { id, specialty } = useLocalSearchParams<{ id: string; specialty?: string }>();
  const { data: services, error, refetch } = useServices();
  const isNew = id === 'new' && specialty !== undefined;
  const service = services?.find((one) => one.id === id);
  return (
    <Screen back title={isNew ? 'Add a service' : 'Service'}>
      {isNew && <ServiceForm specialty={specialty} />}
      {service && <ServiceForm specialty={service.specialty} service={service} />}
      {!isNew && !services && <Pending error={error} onRetry={() => void refetch()} />}
      {!isNew && services && !service && <Text>We could not find that service.</Text>}
    </Screen>
  );
}
