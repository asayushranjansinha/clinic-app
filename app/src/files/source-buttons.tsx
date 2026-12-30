// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import { useMutation } from '@tanstack/react-query';
import { Camera, FileText, Image } from 'lucide-react-native';
import { Button } from '@/ui/button';
import { ErrorNote } from '@/ui/feedback';
import { choosePdf, choosePhoto, type PickedFile, takePhoto } from './pick';

/** The ways to bring in a file. */
export function SourceButtons({ onPicked }: { onPicked: (file: PickedFile) => void }) {
  const pick = useMutation({
    networkMode: 'always',
    mutationFn: (from: () => Promise<PickedFile | null>) => from(),
    onSuccess: (file) => file && onPicked(file),
  });
  return (
    <>
      <Button label="Take a photo" icon={Camera} disabled={pick.isPending} onPress={() => pick.mutate(takePhoto)} />
      <Button label="Choose a photo" kind="soft" icon={Image} disabled={pick.isPending} onPress={() => pick.mutate(choosePhoto)} />
      <Button label="Choose a PDF" kind="soft" icon={FileText} disabled={pick.isPending} onPress={() => pick.mutate(choosePdf)} />
      <ErrorNote error={pick.error} />
    </>
  );
}
