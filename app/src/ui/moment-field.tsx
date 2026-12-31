// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import { formatTime } from '@clinic/shared';
import DateTimePicker, { DateTimePickerAndroid } from '@react-native-community/datetimepicker';
import type { ReactNode } from 'react';
import { Platform, Pressable, StyleSheet, View } from 'react-native';
import { formatFullDate } from './format';
import { Text } from './text';
import { colors, radius, space } from './theme';

interface MomentFieldProps {
  label: string;
  /** A day as "YYYY-MM-DD", or a time as "HH:MM". Neither is tied to a timezone. */
  value: string;
  onChange: (value: string) => void;
}

/** Chooses a day with the phone's own calendar. */
export function DayField({ label, value, onChange, earliest, latest }: MomentFieldProps & { earliest?: string; latest?: string }) {
  const limits = {
    ...(earliest && { minimumDate: dayToDate(earliest) }),
    ...(latest && { maximumDate: dayToDate(latest) }),
  };
  if (Platform.OS === 'android') {
    const open = () =>
      DateTimePickerAndroid.open({
        mode: 'date',
        value: dayToDate(value),
        ...limits,
        onValueChange: (_, date) => onChange(dateToDay(date)),
      });
    return <Opener label={label} shown={formatFullDate(value)} onPress={open} />;
  }
  return (
    <Box label={label}>
      <DateTimePicker
        mode="date"
        display="compact"
        accessibilityLabel={label}
        accentColor={colors.highlight}
        themeVariant="light"
        locale="en-IN"
        value={dayToDate(value)}
        {...limits}
        onValueChange={(_, date) => onChange(dateToDay(date))}
      />
    </Box>
  );
}

/** Chooses a time with the phone's own wheel, in steps of five minutes. */
export function TimeField({ label, value, onChange }: MomentFieldProps) {
  if (Platform.OS === 'android') {
    const open = () =>
      DateTimePickerAndroid.open({
        mode: 'time',
        display: 'spinner',
        minuteInterval: 5,
        is24Hour: false,
        value: timeToDate(value),
        onValueChange: (_, date) => onChange(dateToTime(date)),
      });
    return <Opener label={label} shown={formatTime(value)} onPress={open} />;
  }
  return (
    <Box label={label}>
      <DateTimePicker
        mode="time"
        display="compact"
        accessibilityLabel={label}
        minuteInterval={5}
        themeVariant="light"
        locale="en-IN"
        value={timeToDate(value)}
        onValueChange={(_, date) => onChange(dateToTime(date))}
      />
    </Box>
  );
}

/** Android has no small picker to put on a page, only a window that opens over it. */
function Opener({ label, shown, onPress }: { label: string; shown: string; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${label}, ${shown}`}
      onPress={onPress}
      style={({ pressed }) => pressed && styles.pressed}
    >
      <Box label={label}>
        <View style={styles.shown}>
          <Text variant="label">{shown}</Text>
        </View>
      </Box>
    </Pressable>
  );
}

function Box({ label, children }: { label: string; children: ReactNode }) {
  return (
    <View style={styles.box}>
      <Text variant="label" style={styles.label}>{label}</Text>
      {children}
    </View>
  );
}

const two = (value: number) => String(value).padStart(2, '0');

// The picker speaks in moments of the phone's timezone, so both ways use its local parts.
const dayToDate = (day: string) => new Date(`${day}T12:00:00`);
const dateToDay = (date: Date) => `${date.getFullYear()}-${two(date.getMonth() + 1)}-${two(date.getDate())}`;
const timeToDate = (time: string) => new Date(`2027-01-01T${time}:00`);
const dateToTime = (date: Date) => `${two(date.getHours())}:${two(date.getMinutes())}`;

const styles = StyleSheet.create({
  box: {
    minHeight: 56,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    paddingLeft: space.lg,
    paddingRight: space.md,
    borderRadius: radius.md,
    backgroundColor: colors.raised,
  },
  label: { flex: 1 },
  shown: { paddingHorizontal: space.md, paddingVertical: space.sm, borderRadius: radius.sm, backgroundColor: colors.canvas },
  pressed: { opacity: 0.6 },
});
