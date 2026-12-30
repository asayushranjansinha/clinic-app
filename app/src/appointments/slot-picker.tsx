// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import { addDays, formatTime } from '@clinic/shared';
import { StyleSheet, View } from 'react-native';
import { isOffline } from '@/api/client';
import type { OpenSession, Slot } from '@/api/types';
import { Button } from '@/ui/button';
import { Choice } from '@/ui/choice';
import { NotSaved, Pending } from '@/ui/feedback';
import { DayField } from '@/ui/moment-field';
import { Text } from '@/ui/text';
import { colors, space } from '@/ui/theme';

interface SlotPickerProps {
  /** What the server said about this doctor and day. */
  slots: { data: OpenSession[] | undefined; error: unknown; refetch: () => Promise<unknown> };
  date: string;
  today: string;
  /** The last day that can be picked, if there is one. */
  latest?: string;
  value: Slot | null;
  /** Emergencies may take a token after the last one. */
  urgent?: boolean;
  onDate: (date: string) => void;
  onChange: (slot: Slot) => void;
}

/** Picks a day, then one of the times or tokens still free on it. */
export function SlotPicker({ slots, date, today, latest, value, urgent = false, onDate, onChange }: SlotPickerProps) {
  const { data: sessions, error, refetch } = slots;
  const open = sessions?.filter((s) => s.times.length > 0 || s.tokensLeft > 0 || (urgent && s.bookingMode === 'token'));
  return (
    <>
      <DayField label="Day" value={date} earliest={today} {...(latest && { latest })} onChange={onDate} />
      {!open && isOffline(error) && <NotSaved what="The free times of this day are" />}
      {!open && !isOffline(error) && <Pending error={error} onRetry={() => void refetch()} />}
      {open?.map((session) => (
        <Session key={session.hoursId} session={session} date={date} value={value} onChange={onChange} />
      ))}
      {open?.length === 0 && (
        <View style={styles.none}>
          <Text color={colors.muted}>
            {sessions?.length ? 'Everything is taken on this day.' : 'The doctor is not seeing patients on this day.'}
          </Text>
          {(!latest || date < latest) && (
            <Button label="Try the next day" kind="soft" onPress={() => onDate(addDays(date, 1))} />
          )}
        </View>
      )}
    </>
  );
}

interface SessionProps {
  session: OpenSession;
  date: string;
  value: Slot | null;
  onChange: (slot: Slot) => void;
}

function Session({ session, date, value, onChange }: SessionProps) {
  const { hoursId, opensAt, closesAt, bookingMode, times, tokensLeft } = session;
  const hours = `${formatTime(opensAt)} to ${formatTime(closesAt)}`;
  if (bookingMode === 'token') {
    const left = tokensLeft === 1 ? '1 token left' : `${tokensLeft} tokens left`;
    return (
      <Choice
        label={hours}
        options={[{ value: hoursId, label: tokensLeft ? `Next token, ${left}` : 'Extra token' }]}
        selected={value?.kind === 'token' ? [value.hoursId] : []}
        onToggle={() => onChange({ kind: 'token', date, hoursId })}
      />
    );
  }
  return (
    <Choice
      label={hours}
      options={times.map((time) => ({ value: time, label: formatTime(time) }))}
      selected={value?.kind === 'time' ? [value.time] : []}
      onToggle={(time) => onChange({ kind: 'time', date, time })}
    />
  );
}

const styles = StyleSheet.create({ none: { gap: space.md } });
