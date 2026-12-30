// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import { useLocalSearchParams } from 'expo-router';
import { useLegalDocuments } from '@/api/queries';
import type { LegalDocument } from '@/api/types';
import { Pending } from '@/ui/feedback';
import { formatDay } from '@/ui/format';
import { Screen } from '@/ui/screen';
import { Text } from '@/ui/text';
import { colors } from '@/ui/theme';

const TITLES: Record<LegalDocument['kind'], string> = { terms: 'Terms of use', privacy: 'Privacy policy' };
const HEADING = '## ';

/** Open to everyone, signed in or not. */
export default function Legal() {
  const { kind } = useLocalSearchParams<{ kind: LegalDocument['kind'] }>();
  const legal = useLegalDocuments();
  const document = legal.data?.find((candidate) => candidate.kind === kind);
  return (
    <Screen back title={document?.title ?? TITLES[kind]}>
      {document ? (
        <>
          <Text variant="caption" color={colors.muted}>
            Version {document.version}, published {formatDay(document.publishedAt)}
          </Text>
          <Body text={document.body} />
        </>
      ) : (
        <Pending error={legal.error} onRetry={legal.refetch} />
      )}
    </Screen>
  );
}

function Body({ text }: { text: string }) {
  return text.split(/\n{2,}/).map((block, index) => {
    // A heading's paragraph may follow on the very next line.
    const [first = '', ...rest] = block.split('\n');
    if (!first.startsWith(HEADING)) return <Text key={index}>{block}</Text>;
    return (
      <Text key={index}>
        <Text variant="heading">{first.slice(HEADING.length)}</Text>
        {rest.length > 0 && `\n${rest.join('\n')}`}
      </Text>
    );
  });
}
