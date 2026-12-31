// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import { normalisePhone } from '@clinic/shared';
import { useMutation } from '@tanstack/react-query';
import { Link } from 'expo-router';
import { useState } from 'react';
import { StyleSheet } from 'react-native';
import { requestWhenReached } from '@/api/client';
import { useClinic } from '@/api/queries';
import type { CodeSent, SignedIn } from '@/api/types';
import { LegalLinks } from '@/legal/legal-links';
import { CodeStep } from '@/session/code-step';
import { deviceName } from '@/session/device-name';
import { sessionStore } from '@/session/session-store';
import { SignInFrame } from '@/session/sign-in-frame';
import { Button } from '@/ui/button';
import { ErrorNote } from '@/ui/feedback';
import { Field } from '@/ui/field';
import { Text } from '@/ui/text';
import { space } from '@/ui/theme';

const askForCode = (phone: string) =>
  requestWhenReached<CodeSent>('/v1/patient-auth/code', { method: 'POST', body: { phone } });

const INVITED = 'You will need the invite code you were given.';
const UNINVITED = 'We will send a 6-digit code to sign you in.';

export function PatientSignIn() {
  // Unknown until the clinic has answered, and nothing is promised before that.
  const isInvited = useClinic().data?.demo;
  const [typed, setTyped] = useState('');
  const phone = normalisePhone(typed);
  const code = useMutation({ mutationFn: askForCode });

  const verify = async (digits: string) => {
    const body = { phone, code: digits, deviceName };
    await sessionStore.signIn(await requestWhenReached<SignedIn>('/v1/patient-auth/verify', { method: 'POST', body }));
  };

  return (
    <SignInFrame
      heading={code.data ? (isInvited ? 'Enter the' : 'Check your') : 'Your clinic,'}
      softHeading={code.data ? (isInvited ? 'invite code' : 'messages') : 'in your pocket'}
      footer={
        <>
          <Link href="/staff-sign-in" style={styles.link}>
            <Text variant="label">I work at this clinic</Text>
          </Link>
          <LegalLinks />
        </>
      }
    >
      {code.data && phone ? (
        <CodeStep
          phone={phone}
          resendAfterSeconds={code.data.resendAfterSeconds}
          onVerify={verify}
          onResend={async () => (await askForCode(phone)).resendAfterSeconds}
          onChangeNumber={code.reset}
        />
      ) : (
        <>
          <Field
            label="Mobile number"
            prefix="+91"
            hint={isInvited === undefined ? undefined : isInvited ? INVITED : UNINVITED}
            keyboardType="phone-pad"
            autoComplete="tel"
            textContentType="telephoneNumber"
            value={typed}
            onChangeText={setTyped}
          />
          <ErrorNote error={code.error} />
          <Button
            label={isInvited === false ? 'Send code' : 'Continue'}
            busy={code.isPending}
            disabled={!phone}
            onPress={() => phone && code.mutate(phone)}
          />
        </>
      )}
    </SignInFrame>
  );
}

const styles = StyleSheet.create({ link: { alignSelf: 'center', padding: space.md } });
