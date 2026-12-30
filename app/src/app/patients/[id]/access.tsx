// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import { formatPhone } from '@clinic/shared';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { ShieldCheck, Smartphone, UserRound } from 'lucide-react-native';
import { Alert, StyleSheet, View } from 'react-native';
import { RELATION_TO_CALLER } from '@/access/relations';
import { useAccess, useOperation, usePatient } from '@/api/queries';
import type { AccessPage, Patient } from '@/api/types';
import { PatientRows } from '@/patients/patient-rows';
import { Button } from '@/ui/button';
import { ErrorNote, Pending } from '@/ui/feedback';
import { formatFullDate } from '@/ui/format';
import { List, Row } from '@/ui/list';
import { ProfileHead } from '@/ui/profile-head';
import { Screen } from '@/ui/screen';
import { Text } from '@/ui/text';
import { colors, space } from '@/ui/theme';

/** Who can open a patient's records in the app, and the check that lets them. */
export default function AccessScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const patient = usePatient(id);
  const access = useAccess(id);
  const retry = () => void Promise.all([patient.refetch(), access.refetch()]);
  return (
    <Screen back title="App access">
      {patient.data && access.data ? (
        <Access patient={patient.data.patient} page={access.data} />
      ) : (
        <Pending error={patient.error ?? access.error} onRetry={retry} />
      )}
    </Screen>
  );
}

function Access({ patient, page: { access, sameAs } }: { patient: Patient; page: AccessPage }) {
  const router = useRouter();
  const { id: patientId, fullName } = patient;
  const confirm = useOperation('confirm_access');
  const link = useOperation('link_record');
  const remove = useOperation('remove_access');
  const signOut = useOperation<{ patientId: string }, { phones: number }>('sign_out_patient');
  const busy = [confirm, link, remove, signOut].some(({ isPending }) => isPending);

  if (!access) {
    return (
      <>
        <ProfileHead name={fullName} />
        <Text color={colors.muted}>
          Nobody sees these records in the app. The patient can sign in with their mobile number and add themselves. You then check who
          they are here.
        </Text>
      </>
    );
  }
  const { phone, relation, confirmed } = access;

  const askToJoin = (same: Patient) =>
    Alert.alert(`Is this the same ${same.fullName}?`, 'Visits booked in the app move to this record, and the person sees it in their app.', [
      { text: 'No', style: 'cancel' },
      {
        text: 'Yes, the same person',
        onPress: () =>
          link.mutate(
            { fromId: patientId, toId: same.id },
            { onSuccess: () => router.replace({ pathname: '/patients/[id]', params: { id: same.id } }) },
          ),
      },
    ]);
  const askToRemove = () =>
    Alert.alert(`Close ${fullName}'s records in the app?`, `${formatPhone(phone)} will no longer see or book anything for them.`, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Close', style: 'destructive', onPress: () => remove.mutate({ patientId }) },
    ]);
  const askToSignOut = () =>
    Alert.alert('Sign out all their phones?', 'For a lost phone. They sign in again with a new code.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Sign out', style: 'destructive', onPress: () => signOut.mutate({ patientId }) },
    ]);

  return (
    <>
      <ProfileHead name={fullName} status={confirmed ? 'Confirmed' : 'Not checked yet'} active={confirmed !== null} />
      <List>
        <Row icon={Smartphone} title={formatPhone(phone)} detail="Signs in with this number" />
        <Row
          icon={UserRound}
          title={RELATION_TO_CALLER[relation]}
          detail="Who they say the patient is"
        />
        {confirmed && (
          <Row icon={ShieldCheck} title={`Checked by ${confirmed.byName}`} detail={`On ${formatFullDate(confirmed.on)}`} />
        )}
      </List>
      {!confirmed && sameAs.length > 0 && (
        <View style={styles.section}>
          <Text variant="heading">Already a patient here?</Text>
          <Text color={colors.muted}>Tap the record if it is the same person, so everything stays in one place.</Text>
          <PatientRows patients={sameAs} onChoose={askToJoin} />
        </View>
      )}
      <ErrorNote error={confirm.error ?? link.error ?? remove.error ?? signOut.error} />
      {!confirmed && (
        <>
          <Text color={colors.muted}>
            Check that the person in front of you has this number and is allowed to see the records of {fullName}.
          </Text>
          <Button
            label={sameAs.length > 0 ? 'New patient, open their records' : 'Checked, open their records'}
            busy={confirm.isPending || link.isPending}
            disabled={busy}
            onPress={() => confirm.mutate({ patientId })}
          />
        </>
      )}
      <Button
        label={signOut.isSuccess ? 'Signed out' : 'Sign out all their phones'}
        kind="soft"
        busy={signOut.isPending}
        disabled={busy || signOut.isSuccess}
        onPress={askToSignOut}
      />
      <Button label="Close access" kind="danger" busy={remove.isPending} disabled={busy} onPress={askToRemove} />
    </>
  );
}

const styles = StyleSheet.create({ section: { gap: space.md } });
