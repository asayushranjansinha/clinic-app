// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import { ProfileHead } from '@/ui/profile-head';
import { useMyPeople } from './queries';

/** A login goes by the person marked "Me", when there is one. */
export function MyProfileHead({ fallback }: { fallback: string }) {
  const self = useMyPeople().data?.find(({ relation }) => relation === 'self');
  return self ? <ProfileHead name={self.fullName} status="Patient" /> : <ProfileHead name={fallback} />;
}
