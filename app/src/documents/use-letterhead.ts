// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import type { Letterhead } from '@clinic/shared';
import { useClinic, useLogo } from '@/api/queries';

/** The clinic's name, address and logo for the top of a page. Null until they are known. */
export function useLetterhead(): Letterhead | null {
  const { data: clinic } = useClinic();
  const logo = useLogo();
  if (!clinic || logo.isLoading) return null;
  return { name: clinic.name, address: clinic.address, phone: clinic.phone, logo: logo.data ?? null };
}
