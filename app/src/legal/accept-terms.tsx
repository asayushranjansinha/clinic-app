// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import { useMutation } from '@tanstack/react-query';
import { useLegalDocuments } from '@/api/queries';
import type { LegalDocument } from '@/api/types';
import { sessionStore } from '@/session/session-store';
import { SignInFrame } from '@/session/sign-in-frame';
import { Button } from '@/ui/button';
import { ErrorNote, Pending } from '@/ui/feedback';
import { Text } from '@/ui/text';
import { colors } from '@/ui/theme';
import { LegalRows } from './legal-rows';

/** Stands between signing in and the app, for new people and after each new version. */
export function AcceptTerms() {
  const legal = useLegalDocuments();
  const signOut = useMutation({ mutationFn: () => sessionStore.signOut() });
  return (
    <SignInFrame
      heading="Before you start,"
      softHeading="read and accept"
      footer={<Button label="Sign out" kind="quiet" busy={signOut.isPending} onPress={() => signOut.mutate()} />}
    >
      {legal.data ? (
        <Agreement documents={legal.data} onRefused={legal.refetch} />
      ) : (
        <Pending error={legal.error} onRetry={legal.refetch} />
      )}
    </SignInFrame>
  );
}

function Agreement({ documents, onRefused }: { documents: LegalDocument[]; onRefused: () => void }) {
  const accept = useMutation({
    mutationFn: () => sessionStore.acceptTerms(documents.map((document) => document.id)),
    // A refusal means a newer version came out while this one was on screen.
    onError: onRefused,
  });
  return (
    <>
      <LegalRows documents={documents} />
      <Text variant="caption" color={colors.muted}>
        By accepting, you agree to both. We save which versions you accepted and when.
      </Text>
      <ErrorNote error={accept.error} />
      <Button label="Accept and continue" busy={accept.isPending} onPress={() => accept.mutate()} />
    </>
  );
}
