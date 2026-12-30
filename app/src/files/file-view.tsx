// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import { useQuery } from '@tanstack/react-query';
import { useEffect } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import { WebView } from 'react-native-webview';
import type { PatientFile } from '@/api/types';
import { Pending } from '@/ui/feedback';
import { colors, PAGE_MARGIN, radius } from '@/ui/theme';
import { openFile } from './open-file';
import { forgetTemporaryFiles } from './temporary';

/** Shows a photo or a PDF, which can be zoomed. The phone keeps no copy afterwards. */
export function FileView({ path, file: { id, type } }: { path: string; file: Pick<PatientFile, 'id' | 'type'> }) {
  const screen = useWindowDimensions();
  const { data: opened, error, refetch } = useQuery({
    queryKey: ['file', path],
    queryFn: () => openFile(path, id, type),
    gcTime: 0,
    networkMode: 'always',
  });
  useEffect(() => forgetTemporaryFiles, []);
  if (!opened) return <Pending error={error} onRetry={() => void refetch()} />;
  const { uri, ratio } = opened;
  const tallest = screen.height * 0.55;
  const height = ratio === null ? tallest : Math.min((screen.width - 2 * PAGE_MARGIN) * ratio, tallest);
  return (
    <View style={[styles.frame, { height }]}>
      <WebView
        source={{ uri }}
        originWhitelist={['file://*']}
        // A link inside a document must not lead anywhere from here.
        onShouldStartLoadWithRequest={({ url }) => url === uri}
        javaScriptEnabled={false}
        allowFileAccess
        nestedScrollEnabled
        style={styles.page}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  frame: { borderRadius: radius.lg, overflow: 'hidden', backgroundColor: colors.surface },
  page: { backgroundColor: colors.surface },
});
