// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import { useQueryClient } from '@tanstack/react-query';
import { CloudOff } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { ActivityIndicator } from 'react-native';
import { colors } from '@/ui/theme';
import { Note } from './connection-note';
import { useReach } from './use-offline';

/** An answer usually comes sooner than this, and a note that only flashes past would worry people. */
const PATIENCE_MS = 2_500;

/** For pages that need the clinic to answer before anyone can go on. A resting server takes a minute to wake. */
export function ReachingNote() {
  const client = useQueryClient();
  const reach = useReach();
  const [isSlow, setIsSlow] = useState(false);

  useEffect(() => {
    if (reach !== 'untried') return;
    const timer = setTimeout(() => setIsSlow(true), PATIENCE_MS);
    return () => {
      clearTimeout(timer);
      setIsSlow(false);
    };
  }, [reach]);

  const failed = reach === 'unreachable' || reach === 'noInternet';
  // What could not load while the clinic was silent loads now.
  useEffect(() => {
    if (failed) return () => void client.invalidateQueries();
  }, [client, failed]);

  if (reach === 'noInternet') return <Note icon={<CloudOff size={18} color={colors.ink} />} words="No internet. Check your connection." />;
  if (!failed && !isSlow) return null;
  return (
    <Note
      icon={<ActivityIndicator size="small" color={colors.ink} />}
      words="Connecting to the clinic. This can take a minute."
    />
  );
}
