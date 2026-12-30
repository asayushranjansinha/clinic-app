// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import { formatPhone } from '@clinic/shared';
import { useRouter } from 'expo-router';
import { Smartphone } from 'lucide-react-native';
import { useState } from 'react';
import { Alert, StyleSheet, View } from 'react-native';
import { useOperation } from '@/api/queries';
import type { StaffMember } from '@/api/types';
import { useSession } from '@/session/use-session';
import { Button } from '@/ui/button';
import { ErrorNote } from '@/ui/feedback';
import { formatMoment } from '@/ui/format';
import { List, Row } from '@/ui/list';
import { ProfileHead } from '@/ui/profile-head';
import { Screen } from '@/ui/screen';
import { Text } from '@/ui/text';
import { space } from '@/ui/theme';
import { IssuedPasswordField } from './issued-password-field';
import { isComplete, MIN_PASSWORD, type Profile, ProfileForm } from './profile-form';

export function EditStaff({ person }: { person: StaffMember }) {
  const router = useRouter();
  const isSelf = useSession()?.user.id === person.id;
  const { name, isOwner, isDoctor, isReception, specialty, registrationNo } = person;
  const [profile, setProfile] = useState<Profile>({ name, isOwner, isDoctor, isReception, specialty, registrationNo });
  const update = useOperation('update_staff');

  const save = (active: boolean) =>
    update.mutate({ id: person.id, version: person.version, active, profile }, { onSuccess: () => router.back() });

  const confirmSwitchOff = () =>
    Alert.alert(`Switch off ${name}?`, 'They are signed out at once. Their past work stays in the records.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Switch off', style: 'destructive', onPress: () => save(false) },
    ]);

  return (
    <Screen back title="Team member">
      <ProfileHead
        name={name}
        detail={formatPhone(person.phone)}
        status={person.active ? 'Active' : 'Switched off'}
        active={person.active}
      />
      <ProfileForm profile={profile} onChange={setProfile} />
      <ErrorNote error={update.error} />
      <Button
        label={person.active ? 'Save changes' : 'Save and switch on'}
        busy={update.isPending}
        disabled={!isComplete(profile)}
        onPress={() => save(true)}
      />
      <Phones devices={person.devices} />
      <ResetPassword personId={person.id} />
      {person.active && !isSelf && <Button label="Switch off this person" kind="danger" onPress={confirmSwitchOff} />}
    </Screen>
  );
}

function Phones({ devices }: Pick<StaffMember, 'devices'>) {
  const signOut = useOperation('sign_out_device');
  const thisDevice = useSession()?.deviceId;
  if (devices.length === 0) return null;
  return (
    <View style={styles.section}>
      <Text variant="heading">Signed-in phones</Text>
      <List>
        {devices.map((device) => (
          <Row
            key={device.id}
            icon={Smartphone}
            title={device.name}
            detail={device.id === thisDevice ? 'This phone' : `Last used ${formatMoment(device.lastSeenAt)}`}
            trailing={
              device.id !== thisDevice && (
                <Button
                  label="Sign out"
                  kind="soft"
                  compact
                  busy={signOut.isPending}
                  onPress={() => signOut.mutate({ deviceId: device.id })}
                />
              )
            }
          />
        ))}
      </List>
      <ErrorNote error={signOut.error} />
    </View>
  );
}

function ResetPassword({ personId }: { personId: string }) {
  const [password, setPassword] = useState('');
  const reset = useOperation('reset_staff_password');
  const submit = () =>
    reset.mutate(
      { id: personId, password },
      {
        onSuccess: () => {
          setPassword('');
          Alert.alert('Password changed', 'All their phones are signed out. Tell them the new password in person.');
        },
      },
    );
  return (
    <View style={styles.section}>
      <Text variant="heading">Forgotten password</Text>
      <IssuedPasswordField
        label="New password"
        hint="Signs them out everywhere."
        value={password}
        onChangeText={setPassword}
      />
      <ErrorNote error={reset.error} />
      <Button
        label="Set new password"
        kind="soft"
        busy={reset.isPending}
        disabled={password.length < MIN_PASSWORD}
        onPress={submit}
      />
    </View>
  );
}

const styles = StyleSheet.create({ section: { gap: space.md } });
