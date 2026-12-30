// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import { formatReading, READINGS, type ReadingName } from '@clinic/shared';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Circle, Polyline } from 'react-native-svg';
import { formatDate } from '@/ui/format';
import { List, Row } from '@/ui/list';
import { Text } from '@/ui/text';
import { colors, radius, space } from '@/ui/theme';
import type { ReadingPoint } from './describe';

const HEIGHT = 150;
const EDGE = 10;
/** More than this many points cannot be told apart on a phone. The list below has them all. */
const SHOWN = 12;

/** One reading over time: a line to see the direction, and every value under it. */
export function ReadingTrend({ name, history, today }: { name: ReadingName; history: ReadingPoint[]; today: string }) {
  return (
    <>
      {history.length > 1 && <Line name={name} points={history.slice(0, SHOWN).reverse()} today={today} />}
      <List>
        {history.map((point) => (
          <Row
            key={point.visitId}
            title={formatReading(name, point.readings) ?? ''}
            detail={formatDate(point.date, today)}
          />
        ))}
      </List>
    </>
  );
}

function Line({ name, points, today }: { name: ReadingName; points: ReadingPoint[]; today: string }) {
  const [width, setWidth] = useState(0);
  const { parts } = READINGS[name];
  const values = points.flatMap(({ readings }) =>
    readings.filter(({ type }) => parts.some((part) => part.type === type)).map(({ value }) => value),
  );
  const lowest = Math.min(...values);
  // Equal values draw a flat line instead of dividing by zero.
  const range = Math.max(...values) - lowest || 1;
  const x = (index: number) => EDGE + (index / (points.length - 1)) * (width - 2 * EDGE);
  const y = (value: number) => HEIGHT - EDGE - ((value - lowest) / range) * (HEIGHT - 2 * EDGE);
  const lines = parts.map(({ type }) =>
    points.flatMap(({ readings }, index) => {
      const reading = readings.find((one) => one.type === type);
      return reading ? [{ x: x(index), y: y(reading.value) }] : [];
    }),
  );
  return (
    <View
      accessible
      accessibilityLabel={`${READINGS[name].label} from ${lowest} to ${Math.max(...values)}`}
      style={styles.card}
    >
      <View onLayout={(event) => setWidth(event.nativeEvent.layout.width)} style={styles.plot}>
        {width > 0 && (
          <Svg width={width} height={HEIGHT}>
            {lines.map((line, index) => (
              <Polyline
                key={parts[index]!.type}
                points={line.map((point) => `${point.x},${point.y}`).join(' ')}
                fill="none"
                stroke={colors.highlight}
                strokeWidth={2.5}
                strokeLinejoin="round"
              />
            ))}
            {lines.flat().map((point, index) => (
              <Circle key={index} cx={point.x} cy={point.y} r={5} fill={colors.highlight} />
            ))}
          </Svg>
        )}
      </View>
      <View style={styles.ends}>
        <Text variant="caption" color={colors.muted}>{formatDate(points[0]!.date, today)}</Text>
        <Text variant="caption" color={colors.muted}>{formatDate(points.at(-1)!.date, today)}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: colors.surface, borderRadius: radius.lg, padding: space.lg, gap: space.sm },
  plot: { height: HEIGHT },
  ends: { flexDirection: 'row', justifyContent: 'space-between' },
});
