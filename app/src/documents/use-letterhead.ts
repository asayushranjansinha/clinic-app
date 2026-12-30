// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import type { Letterhead } from '@clinic/shared';
import { useClinic } from '@/api/queries';

/** The clinic's name and address for the top of a page. Null until they are known. */
export function useLetterhead(): Letterhead | null {
  const { data } = useClinic();
  return data ? { name: data.name, address: data.address, phone: data.phone, logo: null } : null;
}
