// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import { PatientHome } from '@/home/patient-home';
import { StaffHome } from '@/home/staff-home';
import { AcceptTerms } from '@/legal/accept-terms';
import { PatientSignIn } from '@/session/patient-sign-in';
import { useSession } from '@/session/use-session';

/**
 * Shows each person their side of the app. Signing in or out closes every guarded
 * screen above this one, so the right side appears without any redirect.
 */
export default function Index() {
  const session = useSession();
  if (!session) return <PatientSignIn />;
  if (session.termsPending) return <AcceptTerms />;
  return session.audience === 'staff' ? <StaffHome /> : <PatientHome />;
}
