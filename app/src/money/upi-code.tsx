// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import { StyleSheet, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { encode } from 'uqr';
import { radius, space } from '@/ui/theme';

/** Always black on white, which is what scanners read best. */
const PAPER = '#FFFFFF';
const INK = '#000000';
/** Empty squares around the code. Scanners need them to find its edges. */
const QUIET_ZONE = 4;

/** A UPI link as a QR code, for paying from another phone. */
export function UpiCode({ link }: { link: string }) {
  const { data, size } = encode(link, { ecc: 'M', border: QUIET_ZONE });
  const squares = data.flatMap((row, y) => row.flatMap((isDark, x) => (isDark ? `M${x} ${y}h1v1h-1z` : [])));
  return (
    <View accessible accessibilityRole="image" accessibilityLabel="QR code to pay by UPI" style={styles.paper}>
      <Svg width="100%" height="100%" viewBox={`0 0 ${size} ${size}`}>
        <Path d={squares.join('')} fill={INK} />
      </Svg>
    </View>
  );
}

const styles = StyleSheet.create({
  paper: { alignSelf: 'center', width: 260, height: 260, padding: space.xs, borderRadius: radius.lg, backgroundColor: PAPER },
});
