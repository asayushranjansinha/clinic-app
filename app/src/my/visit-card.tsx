// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import { formatDuration, formatTime, specialtyName } from '@clinic/shared';
import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { HeroCard } from '@/ui/card';
import { Chip } from '@/ui/chip';
import { formatDate } from '@/ui/format';
import { Text } from '@/ui/text';
import { colors, radius, space } from '@/ui/theme';
import { describeMyStatus } from './describe';
import { useQueue } from './queries';
import type { MyVisit, Queue } from './types';

interface VisitCardProps {
  visit: MyVisit;
  today: string;
  /** Says whose visit it is, where that is not clear from the page. */
  showPerson?: boolean;
  /** Buttons at the bottom of the card. */
  children?: ReactNode;
}

/** When a visit is, and on the day itself how long it may still take. */
export function VisitCard({ visit, today, showPerson = false, children }: VisitCardProps) {
  const { date, startsAt, endsAt, tokenNo, doctor, person, status } = visit;
  const isToday = date === today;
  const queue = useQueue(visit.id, isToday && (status === 'booked' || status === 'arrived')).data;
  const statusName = describeMyStatus(visit, today);
  return (
    <HeroCard>
      <View style={styles.top}>
        <Text variant="caption" color={colors.onPrimaryMuted} style={styles.day}>
          {isToday ? 'Today' : formatDate(date, today)}
        </Text>
        {statusName && <Chip label={statusName} tone={status === 'requested' ? 'neutral' : 'highlight'} />}
      </View>
      <View style={styles.words}>
        <Text variant="title" color={colors.onPrimary}>
          {tokenNo === null ? formatTime(startsAt) : `Token ${tokenNo}`}
        </Text>
        {/* A token has no time of its own, so the hours it belongs to are shown. */}
        {tokenNo !== null && (
          <Text color={colors.onPrimary}>{formatTime(startsAt)} to {formatTime(endsAt)}</Text>
        )}
        <Text color={colors.onPrimaryMuted}>
          {[showPerson && person.fullName, doctor.name, doctor.specialty && specialtyName(doctor.specialty)]
            .filter(Boolean)
            .join(' · ')}
        </Text>
      </View>
      {queue && <QueuePanel queue={queue} />}
      {children}
    </HeroCard>
  );
}

function QueuePanel({ queue: { ahead, nowSeeing, expectedAt, lateMinutes } }: { queue: Queue }) {
  const before = ahead === 0 ? 'You are next' : ahead === 1 ? '1 person before you' : `${ahead} people before you`;
  return (
    <View accessibilityLiveRegion="polite" style={styles.panel}>
      {lateMinutes > 0 && (
        <Text variant="label" color={colors.onPrimary}>The doctor is running about {formatDuration(lateMinutes)} late</Text>
      )}
      <Text variant="label" color={colors.onPrimary}>{before}</Text>
      <Text variant="caption" color={colors.onPrimaryMuted}>
        {[expectedAt && `Your turn is at about ${formatTime(expectedAt)}`, nowSeeing !== null && `Token ${nowSeeing} is inside now`]
          .filter(Boolean)
          .join('. ')}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  top: { minHeight: 30, flexDirection: 'row', alignItems: 'center', gap: space.md },
  day: { flex: 1 },
  words: { gap: space.xs },
  panel: { gap: 2, borderRadius: radius.md, padding: space.lg, backgroundColor: colors.onPrimaryPanel },
});
