// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import type { TimeOff } from '@clinic/shared';
import { CalendarOff } from 'lucide-react-native';
import { Alert } from 'react-native';
import { useOperation } from '@/api/queries';
import { Button } from '@/ui/button';
import { ErrorNote } from '@/ui/feedback';
import { List, Row } from '@/ui/list';
import { describeTimeOff } from './describe';

export function TimeOffList({ timeOff }: { timeOff: TimeOff[] }) {
  const remove = useOperation<{ id: string }>('remove_time_off');
  const confirmRemoval = (off: TimeOff) =>
    Alert.alert('Remove this time off?', `Patients can be booked again on ${describeTimeOff(off)}.`, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Remove', style: 'destructive', onPress: () => remove.mutate({ id: off.id }) },
    ]);
  return (
    <>
      <List>
        {timeOff.map((off) => (
          <Row
            key={off.id}
            icon={CalendarOff}
            title={describeTimeOff(off)}
            {...(off.reason && { detail: off.reason })}
            trailing={
              <Button
                label="Remove"
                kind="soft"
                compact
                busy={remove.isPending && remove.variables.id === off.id}
                onPress={() => confirmRemoval(off)}
              />
            }
          />
        ))}
      </List>
      <ErrorNote error={remove.error} />
    </>
  );
}
