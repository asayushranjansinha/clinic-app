// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import { formatPhone } from '@clinic/shared';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { MessageCircle, Pencil, Phone, Smartphone, TriangleAlert, UserRoundSearch } from 'lucide-react-native';
import { Linking, StyleSheet, View } from 'react-native';
import { usePatient } from '@/api/queries';
import type { Patient } from '@/api/types';
import { PatientVisits } from '@/appointments/patient-visits';
import { CareSummary } from '@/clinical/care-summary';
import { MoneySummary } from '@/money/money-summary';
import { describePerson } from '@/patients/describe';
import { PatientRows } from '@/patients/patient-rows';
import { LatestPrescription } from '@/prescriptions/latest-prescription';
import { usePermissions } from '@/session/use-session';
import { Button } from '@/ui/button';
import { Pending } from '@/ui/feedback';
import { List, Row } from '@/ui/list';
import { ProfileHead } from '@/ui/profile-head';
import { Screen } from '@/ui/screen';
import { Text } from '@/ui/text';
import { space } from '@/ui/theme';

export default function PatientScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { data, error, refetch } = usePatient(id);
  const may = usePermissions();
  return (
    <Screen back title="Patient">
      {data ? (
        <>
          <Summary patient={data.patient} />
          {may('clinical.read') && <CareSummary patientId={id} canAdd={!data.patient.archived} />}
          {may('prescriptions.print') && !may('clinical.read') && <LatestPrescription patient={data.patient} />}
          {may('schedule.manage') && <PatientVisits patientId={id} canBook={!data.patient.archived} />}
          {may('payments.take') && <MoneySummary patientId={id} />}
          {data.sameNumber.length > 0 && (
            <View style={styles.section}>
              <Text variant="heading">Same number</Text>
              <PatientRows patients={data.sameNumber} />
            </View>
          )}
        </>
      ) : (
        <Pending error={error} onRetry={() => void refetch()} />
      )}
    </Screen>
  );
}

function Summary({ patient }: { patient: Patient }) {
  const router = useRouter();
  const may = usePermissions();
  const { id, fullName, phone, allergies, whatsappOk, archived } = patient;
  return (
    <>
      <ProfileHead
        name={fullName}
        detail={describePerson(patient)}
        {...(archived && { status: 'Removed from list', active: false })}
      />
      <List>
        <Row
          icon={TriangleAlert}
          tone={allergies.length ? 'danger' : 'normal'}
          title={allergies.length ? `Allergic to ${allergies.join(', ')}` : 'No allergies recorded'}
        />
        {phone ? (
          <Row
            icon={Phone}
            title={formatPhone(phone)}
            detail="Tap to call"
            onPress={() => void Linking.openURL(`tel:${phone}`)}
          />
        ) : (
          <Row icon={Phone} title="No mobile number" />
        )}
        {phone && (
          <Row
            icon={MessageCircle}
            title="WhatsApp messages"
            detail={whatsappOk ? 'Agreed to receive them' : 'Has not agreed'}
          />
        )}
        {!archived && (
          <Row
            icon={Smartphone}
            title="App access"
            detail="Who sees these records on their phone"
            onPress={() => router.push({ pathname: '/patients/[id]/access', params: { id } })}
          />
        )}
        {!archived && may('recovery.view') && (
          <Row
            icon={UserRoundSearch}
            title="Follow-up"
            detail="Overdue visits and payments, and calls made"
            onPress={() => router.push({ pathname: '/patients/[id]/follow-up', params: { id } })}
          />
        )}
      </List>
      <Button
        label="Edit details"
        kind="soft"
        icon={Pencil}
        onPress={() => router.push({ pathname: '/patients/[id]/edit', params: { id } })}
      />
    </>
  );
}

const styles = StyleSheet.create({ section: { gap: space.md } });
