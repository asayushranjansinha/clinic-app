// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import { uuidv7 } from '@clinic/shared';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { File } from 'expo-file-system';
import { useRef } from 'react';
import { ApiError, sendFile } from '@/api/client';
import { outbox } from '@/offline/outbox';
import { sessionStore } from '@/session/session-store';
import type { PickedFile } from './pick';

interface Upload {
  file: PickedFile;
  fields?: Record<string, string>;
}

/** Sends a file to the clinic. Trying the same one again after a lost reply never adds it twice. */
export function useUpload(path: string, maxMb: number) {
  const client = useQueryClient();
  const pending = useRef<{ id: string; content: string } | null>(null);
  return useMutation({
    networkMode: 'always',
    mutationFn: async ({ file: picked, fields = {} }: Upload) => {
      const file = new File(picked.uri);
      if (file.size > maxMb * 1024 * 1024) {
        throw new ApiError('too_large', `This file is too large. It can be up to ${maxMb} MB.`);
      }
      await outbox.sendFirst();
      const content = JSON.stringify([picked.uri, fields]);
      if (pending.current?.content !== content) pending.current = { id: uuidv7(), content };
      const all = { ...fields, id: pending.current.id };
      await sessionStore.withAccess((token) => sendFile(path, file, all, token));
      pending.current = null;
    },
    onSettled: () => client.invalidateQueries(),
  });
}
