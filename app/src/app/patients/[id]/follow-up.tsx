// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import { uuidv7 } from '@clinic/shared';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { CalendarPlus, CalendarX, ClipboardPen, HandCoins, HeartPulse, type LucideIcon } from 'lucide-react-native';
import { useState } from 'react';
import { useOperation, usePatientRecovery } from '@/api/queries';
import type { FollowUpAction, LostReason, PatientRecovery } from '@/api/types';
import { ContactButtons } from '@/recovery/contact-buttons';
import { describeFollowUp, describeReason } from '@/recovery/describe';
import { FollowUpForm } from '@/recovery/follow-up-form';
import { Button } from '@/ui/button';
import { ErrorNote, Pending } from '@/ui/feedback';
import { formatDate } from '@/ui/format';
import { List, Row } from '@/ui/list';
import { ProfileHead } from '@/ui/profile-head';
import { Screen } from '@/ui/screen';
import { Section } from '@/ui/section';
import { Text } from '@/ui/text';
import { colors } from '@/ui/theme';

const ICONS: Record<LostReason['kind'], LucideIcon> = {
  treatment: ClipboardPen,
  missed: CalendarX,
  check_up: HeartPulse,
  dues: HandCoins,
};

const STATUS: Record<PatientRecovery['standing'], string> = {
  to_contact: 'To contact',
  contacted: 'Waiting for an answer',
  snoozed: 'Reminder set',
  not_returning: 'Not coming back',
  settled: 'On track',
};

/** Why one patient dropped out, what was done about it, and what to do next. */
export default function FollowUpScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { data, error, refetch } = usePatientRecovery(id);
  return (
    <Screen back title="Follow-up" onRefresh={refetch}>
      {data ? <Details recovery={data} /> : <Pending error={error} onRetry={() => void refetch()} />}
    </Screen>
  );
}

function Details({ recovery }: { recovery: PatientRecovery }) {
  const { today, patient, reasons, standing, history } = recovery;
  const router = useRouter();
  const [action, setAction] = useState<FollowUpAction | null>(null);
  const [mainReason] = reasons;
  // With the doctor they stopped seeing, who knows the case.
  const book = () => {
    const doctorId = mainReason && 'doctorId' in mainReason ? mainReason.doctorId : undefined;
    router.push({ pathname: '/appointments/new', params: { patientId: patient.id, ...(doctorId && { doctorId }) } });
  };
  const isHidden = standing === 'snoozed' || standing === 'not_returning';
  return (
    <>
      <ProfileHead name={patient.fullName} status={STATUS[standing]} active={standing !== 'not_returning'} />
      {reasons.length > 0 ? (
        <List>
          {reasons.map((reason, index) => (
            <Row key={index} icon={ICONS[reason.kind]} {...describeReason(reason, today)} />
          ))}
        </List>
      ) : (
        <Text color={colors.muted}>Nothing is overdue. There is no need to get in touch.</Text>
      )}
      {isHidden && <PutBack recovery={recovery} />}
      {!isHidden && mainReason && (
        <>
          <ContactButtons patient={patient} reason={mainReason} onOpened={setAction} />
          <Button
            label="Book a visit"
            kind="soft"
            icon={CalendarPlus}
            onPress={book}
          />
          <FollowUpForm patientId={patient.id} today={today} action={action} onChoose={setAction} />
        </>
      )}
      {history.length > 0 && (
        <Section title="So far">
          {history.map((followUp, index) => {
            const { title, detail } = describeFollowUp(followUp, today);
            return (
              <Row
                key={history.length - index}
                title={title}
                detail={followUp.note ? `${detail}\n${followUp.note}` : detail}
              />
            );
          })}
        </Section>
      )}
    </>
  );
}

/** For someone who changed their mind, or was taken off the list by mistake. */
function PutBack({ recovery: { today, patient, standing, lastFollowUp } }: { recovery: PatientRecovery }) {
  const [id] = useState(() => uuidv7());
  const reopen = useOperation('record_follow_up');
  const until = lastFollowUp?.snoozeUntil;
  return (
    <>
      <Text color={colors.muted}>
        {standing === 'snoozed' && until
          ? `Off the list until ${formatDate(until, today)}.`
          : 'Off the list, unless they come to the clinic again.'}
      </Text>
      <ErrorNote error={reopen.error} />
      <Button
        label="Put back on the list"
        kind="soft"
        busy={reopen.isPending}
        onPress={() => reopen.mutate({ id, patientId: patient.id, action: 'reopened', note: null, snoozeUntil: null })}
      />
    </>
  );
}
