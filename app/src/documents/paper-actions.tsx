// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import { useMutation } from '@tanstack/react-query';
import { Printer, Share2 } from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';
import { Button } from '@/ui/button';
import { ErrorNote } from '@/ui/feedback';
import { space } from '@/ui/theme';
import { type Paper, printPaper, sharePaper } from './paper';

/** Prints a page, or shares it as a PDF. */
export function PaperActions({ paper }: { paper: Paper }) {
  const print = useMutation({ mutationFn: printPaper, networkMode: 'always' });
  const share = useMutation({ mutationFn: sharePaper, networkMode: 'always' });
  const isBusy = print.isPending || share.isPending;
  return (
    <>
      <View style={styles.actions}>
        <Button
          label="Print"
          kind="soft"
          icon={Printer}
          disabled={isBusy}
          onPress={() => print.mutate(paper)}
          style={styles.action}
        />
        <Button
          label="Share PDF"
          kind="soft"
          icon={Share2}
          disabled={isBusy}
          onPress={() => share.mutate(paper)}
          style={styles.action}
        />
      </View>
      <ErrorNote error={print.error ?? share.error} />
    </>
  );
}

const styles = StyleSheet.create({
  actions: { flexDirection: 'row', gap: space.sm },
  action: { flex: 1 },
});
