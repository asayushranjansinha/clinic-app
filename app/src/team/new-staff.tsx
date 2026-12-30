// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import { normalisePhone, uuidv7 } from '@clinic/shared';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { useOperation } from '@/api/queries';
import { Button } from '@/ui/button';
import { ErrorNote } from '@/ui/feedback';
import { Field } from '@/ui/field';
import { Screen } from '@/ui/screen';
import { IssuedPasswordField } from './issued-password-field';
import { emptyProfile, isComplete, MIN_PASSWORD, type Profile, ProfileForm } from './profile-form';

export function NewStaff() {
  const router = useRouter();
  const [id] = useState(() => uuidv7());
  const [profile, setProfile] = useState<Profile>(emptyProfile);
  const [typedPhone, setTypedPhone] = useState('');
  const [password, setPassword] = useState('');
  const add = useOperation('add_staff');
  const phone = normalisePhone(typedPhone);

  return (
    <Screen back title="Add someone">
      <ProfileForm profile={profile} onChange={setProfile} />
      <Field
        label="Mobile number"
        prefix="+91"
        hint="They sign in with this number."
        keyboardType="phone-pad"
        value={typedPhone}
        onChangeText={setTypedPhone}
      />
      <IssuedPasswordField
        label="First password"
        hint="Tell it to them in person."
        value={password}
        onChangeText={setPassword}
      />
      <ErrorNote error={add.error} />
      <Button
        label="Add to team"
        busy={add.isPending}
        disabled={!phone || password.length < MIN_PASSWORD || !isComplete(profile)}
        onPress={() => add.mutate({ id, phone, password, profile }, { onSuccess: () => router.back() })}
      />
    </Screen>
  );
}
