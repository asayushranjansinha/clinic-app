// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import { useRouter } from 'expo-router';
import { IndianRupee } from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';
import { useAccount } from '@/api/queries';
import { Pending } from '@/ui/feedback';
import { List, Row } from '@/ui/list';
import { Text } from '@/ui/text';
import { space } from '@/ui/theme';
import { describeBalance } from './describe';

/** What a patient has to pay, and the way to their bills. */
export function MoneySummary({ patientId }: { patientId: string }) {
  const router = useRouter();
  const { data, error, refetch } = useAccount(patientId);
  return (
    <View style={styles.section}>
      <Text variant="heading">Bills and payments</Text>
      {data ? (
        <List>
          <Row
            icon={IndianRupee}
            title={describeBalance(data)}
            {...(data.unbilled.length > 0 && {
              detail: data.unbilled.length === 1 ? '1 treatment has no bill yet' : `${data.unbilled.length} treatments have no bill yet`,
            })}
            onPress={() => router.push({ pathname: '/patients/[id]/money', params: { id: patientId } })}
          />
        </List>
      ) : (
        <Pending error={error} onRetry={() => void refetch()} />
      )}
    </View>
  );
}

const styles = StyleSheet.create({ section: { gap: space.md } });
