// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import { useMutation, useQuery } from '@tanstack/react-query';
import { startActivityAsync } from 'expo-intent-launcher';
import { FileText } from 'lucide-react-native';
import { useEffect } from 'react';
import { Platform, StyleSheet, useWindowDimensions, View } from 'react-native';
import { WebView } from 'react-native-webview';
import { ApiError } from '@/api/client';
import type { PatientFile } from '@/api/types';
import { Button } from '@/ui/button';
import { ErrorNote, Pending } from '@/ui/feedback';
import { colors, PAGE_MARGIN, radius } from '@/ui/theme';
import { openFile } from './open-file';
import { contentAddress, forgetTemporaryFiles } from './temporary';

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
  if (Platform.OS === 'android' && type === 'application/pdf') return <OpenPdf uri={uri} />;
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

const VIEW = 'android.intent.action.VIEW';
/** Lets the chosen app read this one file, and nothing else of ours. */
const MAY_READ = 1;

/** Android cannot show a PDF inside another app's page, so the phone's own PDF app opens it. */
function OpenPdf({ uri }: { uri: string }) {
  const open = useMutation({
    mutationFn: () =>
      startActivityAsync(VIEW, { data: contentAddress(uri), type: 'application/pdf', flags: MAY_READ }).catch(() => {
        throw new ApiError('no_pdf_app', 'This phone has no app that opens PDFs. Install one, such as Google Drive, and try again.');
      }),
    networkMode: 'always',
  });
  return (
    <>
      <Button label="Open PDF" icon={FileText} busy={open.isPending} onPress={() => open.mutate()} />
      <ErrorNote error={open.error} />
    </>
  );
}

const styles = StyleSheet.create({
  frame: { borderRadius: radius.lg, overflow: 'hidden', backgroundColor: colors.surface },
  page: { backgroundColor: colors.surface },
});
