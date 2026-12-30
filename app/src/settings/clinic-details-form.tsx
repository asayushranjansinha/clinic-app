// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import { normalisePhone } from '@clinic/shared';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { useOperation } from '@/api/queries';
import type { ClinicSettings } from '@/api/types';
import { Button } from '@/ui/button';
import { Choice } from '@/ui/choice';
import { ErrorNote } from '@/ui/feedback';
import { Field } from '@/ui/field';

const NOTICE = [
  { value: '0', label: 'Any time' },
  { value: '1', label: '1 hour before' },
  { value: '2', label: '2 hours before' },
  { value: '4', label: '4 hours before' },
  { value: '12', label: '12 hours before' },
  { value: '24', label: '1 day before' },
] as const;

export function ClinicDetailsForm({ clinic }: { clinic: ClinicSettings }) {
  const router = useRouter();
  const [name, setName] = useState(clinic.name);
  const [typedPhone, setTypedPhone] = useState(clinic.phone.replace(/^\+91/, ''));
  const [address, setAddress] = useState(clinic.address);
  const [upiId, setUpiId] = useState(clinic.upiId ?? '');
  const [notice, setNotice] = useState(String(clinic.changeNoticeHours));
  // The version these fields came from, so a change saved elsewhere meanwhile is noticed.
  const [version] = useState(clinic.version);
  const update = useOperation('update_clinic');
  const phone = normalisePhone(typedPhone);
  const save = () =>
    update.mutate(
      { version, details: { name, phone, address, upiId: upiId.trim() || null, changeNoticeHours: Number(notice) } },
      { onSuccess: () => router.back() },
    );
  return (
    <>
      <Field label="Name" hint="Printed on bills." autoCapitalize="words" maxLength={100} value={name} onChangeText={setName} />
      <Field
        label="Mobile number"
        prefix="+91"
        hint="Patients call this number."
        keyboardType="phone-pad"
        value={typedPhone}
        onChangeText={setTypedPhone}
      />
      <Field label="Address" multiline maxLength={300} value={address} onChangeText={setAddress} />
      <Field
        label="UPI ID"
        hint="Where patients pay by UPI. Leave it empty if you do not use it."
        placeholder="clinic@bank"
        autoCapitalize="none"
        autoCorrect={false}
        keyboardType="email-address"
        value={upiId}
        onChangeText={setUpiId}
      />
      <Choice
        label="Until when can patients move or cancel a visit in the app?"
        options={NOTICE}
        selected={NOTICE.map(({ value }) => value).filter((value) => value === notice)}
        onToggle={setNotice}
      />
      <ErrorNote error={update.error} />
      <Button label="Save changes" busy={update.isPending} disabled={!name.trim() || !phone} onPress={save} />
    </>
  );
}
