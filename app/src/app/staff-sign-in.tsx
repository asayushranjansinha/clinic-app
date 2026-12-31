// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import { normalisePhone } from '@clinic/shared';
import { useMutation } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet } from 'react-native';
import { requestWhenReached } from '@/api/client';
import type { StaffLoginReply } from '@/api/types';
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

/** Password sign in. The server asks owners for a code as a second step. */
export default function StaffSignIn() {
  const router = useRouter();
  const [typed, setTyped] = useState('');
  const [password, setPassword] = useState('');
  const phone = normalisePhone(typed);

  const login = async (code?: string) => {
    const body = { phone, password, deviceName, ...(code && { code }) };
    const reply = await requestWhenReached<StaffLoginReply>('/v1/auth/login', { method: 'POST', body });
    if (reply.step === 'done') await sessionStore.signIn(reply);
    return reply;
  };
  const start = useMutation({ mutationFn: () => login() });
  const resend = async () => {
    const reply = await login();
    return reply.step === 'code' ? reply.resendAfterSeconds : 0;
  };

  const canStart = Boolean(phone && password) && !start.isPending;
  const needsCode = start.data?.step === 'code' ? start.data : null;
  return (
    <SignInFrame
      heading={needsCode ? 'One more step' : 'Welcome back,'}
      softHeading={needsCode ? 'to keep records safe' : 'sign in to work'}
      footer={
        <>
          <Pressable accessibilityRole="button" onPress={() => router.back()} style={styles.link}>
            <Text variant="label">I am a patient</Text>
          </Pressable>
          <LegalLinks />
        </>
      }
    >
      {needsCode && phone ? (
        <CodeStep
          phone={phone}
          resendAfterSeconds={needsCode.resendAfterSeconds}
          onVerify={async (code) => void (await login(code))}
          onResend={resend}
          onChangeNumber={start.reset}
        />
      ) : (
        <>
          <Field
            label="Mobile number"
            prefix="+91"
            keyboardType="phone-pad"
            autoComplete="tel"
            textContentType="username"
            value={typed}
            onChangeText={setTyped}
          />
          <Field
            label="Password"
            secureTextEntry
            autoCapitalize="none"
            autoComplete="current-password"
            textContentType="password"
            value={password}
            onChangeText={setPassword}
            returnKeyType="go"
            onSubmitEditing={() => canStart && start.mutate()}
          />
          <ErrorNote error={start.error} />
          <Button
            label="Sign in"
            busy={start.isPending}
            disabled={!canStart}
            onPress={() => start.mutate()}
          />
        </>
      )}
    </SignInFrame>
  );
}

const styles = StyleSheet.create({ link: { alignSelf: 'center', padding: space.md } });
