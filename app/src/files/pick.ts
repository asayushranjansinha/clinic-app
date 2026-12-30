// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import * as DocumentPicker from 'expo-document-picker';
import { File } from 'expo-file-system';
import * as ImagePicker from 'expo-image-picker';
import { ApiError } from '@/api/client';

/** A copy of what the person chose. Whoever asked for it deletes it with `discard`. */
export interface PickedFile {
  uri: string;
  isPhoto: boolean;
  /** Only documents have a name that means something. */
  name: string | null;
}

// Below 1, the phone also turns its own photo format into JPEG, which every device can open.
const PHOTO: ImagePicker.ImagePickerOptions = { mediaTypes: ['images'], quality: 0.8, exif: false };

const pickedPhoto = ({ assets }: ImagePicker.ImagePickerResult): PickedFile | null =>
  assets?.[0] ? { uri: assets[0].uri, isPhoto: true, name: null } : null;

export async function takePhoto(): Promise<PickedFile | null> {
  const { granted } = await ImagePicker.requestCameraPermissionsAsync();
  if (!granted) throw new ApiError('no_camera', "Allow the camera for this app in your phone's settings.");
  return pickedPhoto(await ImagePicker.launchCameraAsync(PHOTO));
}

export const choosePhoto = async (): Promise<PickedFile | null> =>
  pickedPhoto(await ImagePicker.launchImageLibraryAsync(PHOTO));

export async function choosePdf(): Promise<PickedFile | null> {
  const { assets } = await DocumentPicker.getDocumentAsync({ type: 'application/pdf' });
  return assets?.[0] ? { uri: assets[0].uri, isPhoto: false, name: assets[0].name } : null;
}

export function discard({ uri }: PickedFile): void {
  const file = new File(uri);
  if (file.exists) file.delete();
}
