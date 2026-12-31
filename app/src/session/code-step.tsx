// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import { formatPhone } from '@clinic/shared';
import { type ComponentRef, useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';
import { ApiError } from '@/api/client';
import { useClinic } from '@/api/queries';
import { Button } from '@/ui/button';
import { ErrorNote } from '@/ui/feedback';
import { Text } from '@/ui/text';
import { colors, fonts, radius, space } from '@/ui/theme';

const LENGTH = 6;

interface CodeStepProps {
  phone: string;
  resendAfterSeconds: number;
  onVerify: (code: string) => Promise<void>;
  /** Sends another code and returns the next wait in seconds. */
  onResend: () => Promise<number>;
  onChangeNumber: () => void;
}

export function CodeStep({ phone, resendAfterSeconds, onVerify, onResend, onChangeNumber }: CodeStepProps) {
  const isInvited = useClinic().data?.demo;
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const [wait, setWait] = useCountdown(resendAfterSeconds);
  const input = useRef<ComponentRef<typeof TextInput>>(null);

  const attempt = async (work: () => Promise<void>) => {
    setBusy(true);
    setError(null);
    try {
      await work();
    } catch (caught) {
      setError(caught);
    } finally {
      setBusy(false);
    }
  };

  const change = (text: string) => {
    // Ignored rather than disabled: disabling the input would close the keyboard.
    if (busy) return;
    const digits = text.replace(/\D/g, '').slice(0, LENGTH);
    setCode(digits);
    if (digits.length < LENGTH) return;
    void attempt(async () => {
      try {
        await onVerify(digits);
      } catch (caught) {
        setCode('');
        throw caught;
      }
    });
  };

  const resend = () =>
    attempt(async () => {
      try {
        setWait(await onResend());
      } catch (caught) {
        if (caught instanceof ApiError && caught.retryAfterSeconds) setWait(caught.retryAfterSeconds);
        throw caught;
      }
    });

  return (
    <>
      <Text>
        {isInvited ? 'Enter the invite code to sign in as' : 'Enter the 6-digit code sent to'}
        {'\n'}
        <Text variant="label">{formatPhone(phone)}</Text>
      </Text>
      <Pressable accessible={false} onPress={() => input.current?.focus()} style={styles.boxes}>
        {Array.from({ length: LENGTH }, (_, index) => (
          <View key={index} style={[styles.box, index === code.length && styles.current]}>
            <Text variant="title">{code[index] ?? ''}</Text>
          </View>
        ))}
        {/* The real input lies invisibly on top, so autofill, paste and screen readers work. */}
        <TextInput
          ref={input}
          accessibilityLabel="6-digit code"
          autoFocus
          caretHidden
          keyboardType="number-pad"
          textContentType="oneTimeCode"
          autoComplete="sms-otp"
          maxLength={LENGTH}
          value={code}
          onChangeText={change}
          style={styles.input}
        />
      </Pressable>
      <ErrorNote error={error} />
      {!isInvited && (
        <Button
          label={wait > 0 ? `Send again in ${formatWait(wait)}` : 'Send a new code'}
          kind="soft"
          busy={busy}
          disabled={wait > 0}
          onPress={resend}
        />
      )}
      <Button label="Use a different number" kind="quiet" disabled={busy} onPress={onChangeNumber} />
    </>
  );
}

/** Counts down from a deadline, so it stays right after the app has been in the background. */
function useCountdown(initialSeconds: number): [number, (seconds: number) => void] {
  const [deadline, setDeadline] = useState(() => Date.now() + initialSeconds * 1000);
  const [now, setNow] = useState(() => Date.now());
  const remaining = Math.max(0, Math.ceil((deadline - now) / 1000));
  const running = remaining > 0;
  useEffect(() => {
    if (!running) return;
    const timer = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(timer);
  }, [running]);
  const restart = (seconds: number) => {
    setNow(Date.now());
    setDeadline(Date.now() + seconds * 1000);
  };
  return [remaining, restart];
}

function formatWait(seconds: number): string {
  if (seconds >= 3600) return `${Math.ceil(seconds / 3600)} h`;
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
}

const styles = StyleSheet.create({
  boxes: { flexDirection: 'row', gap: space.sm },
  box: {
    flex: 1,
    height: 58,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.sm,
    borderWidth: 2,
    borderColor: colors.raised,
    backgroundColor: colors.raised,
  },
  current: { borderColor: colors.primary },
  input: { ...StyleSheet.absoluteFill, opacity: 0.02, fontFamily: fonts.body, fontSize: 16 },
});
