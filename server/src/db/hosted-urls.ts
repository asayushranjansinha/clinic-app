// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

/**
 * Works out both logins from the address a database host gives: the owner's, for migrations,
 * and the restricted one the server uses.
 */
export function hostedUrls(given: string, appPassword: string): { ownerUrl: string; appUrl: string } {
  const url = new URL(given);
  // Neon's shared "-pooler" address refuses the search setting that every connection starts with.
  url.hostname = url.hostname.replace(/^([^.]+)-pooler\./, '$1.');
  // Check that it really is the host's server, not only that the connection is encrypted.
  if (url.searchParams.get('sslmode') === 'require') url.searchParams.set('sslmode', 'verify-full');
  const ownerUrl = url.toString();
  url.username = 'clinic_app';
  url.password = encodeURIComponent(appPassword);
  return { ownerUrl, appUrl: url.toString() };
}
