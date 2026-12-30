// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import { useRouter } from 'expo-router';
import { FileText, ShieldCheck } from 'lucide-react-native';
import type { LegalDocument } from '@/api/types';
import { List, Row } from '@/ui/list';

const ICONS = { terms: FileText, privacy: ShieldCheck } as const;

/** The current documents with their versions. Each opens to read. */
export function LegalRows({ documents }: { documents: LegalDocument[] }) {
  const router = useRouter();
  return (
    <List>
      {documents.map(({ id, kind, title, version }) => (
        <Row
          key={id}
          icon={ICONS[kind]}
          title={title}
          detail={`Version ${version}`}
          onPress={() => router.push(`/legal/${kind}`)}
        />
      ))}
    </List>
  );
}
