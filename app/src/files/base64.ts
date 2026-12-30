// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

const CHUNK = 0x8000;

/** Turns bytes into text that fits in a data URL. In pieces, because a call takes only so many arguments. */
export function toBase64(bytes: Uint8Array): string {
  let binary = '';
  for (let start = 0; start < bytes.length; start += CHUNK) {
    binary += String.fromCharCode(...bytes.subarray(start, start + CHUNK));
  }
  return btoa(binary);
}
