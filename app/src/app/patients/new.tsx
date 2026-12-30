// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import { normalisePhone, uuidv7 } from '@clinic/shared';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { useOperation } from '@/api/queries';
import { detailsOf, emptyDraft, PatientForm } from '@/patients/patient-form';
import { RegisteredAlready } from '@/patients/registered-already';
import { Button } from '@/ui/button';
import { ErrorNote } from '@/ui/feedback';
import { Screen } from '@/ui/screen';

export default function NewPatient() {
  const router = useRouter();
  const [id] = useState(() => uuidv7());
  const [draft, setDraft] = useState(emptyDraft);
  const add = useOperation('add_patient');
  const details = detailsOf(draft);
  const phone = normalisePhone(draft.phone);
  const openSaved = () => router.replace({ pathname: '/patients/[id]', params: { id } });

  return (
    <Screen back title="New patient">
      <PatientForm
        draft={draft}
        onChange={setDraft}
        belowPhone={phone && !add.isSuccess && <RegisteredAlready phone={phone} />}
      />
      <ErrorNote error={add.error} />
      <Button
        label="Register"
        busy={add.isPending}
        disabled={!details}
        onPress={() => details && add.mutate({ id, details }, { onSuccess: openSaved })}
      />
    </Screen>
  );
}
