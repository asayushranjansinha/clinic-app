// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import { formatPhone } from '@clinic/shared';
import { useMutation } from '@tanstack/react-query';
import { MessageCircle, Phone } from 'lucide-react-native';
import { Linking } from 'react-native';
import { ApiError } from '@/api/client';
import { useClinic } from '@/api/queries';
import type { FollowUpAction, LostPerson, LostReason } from '@/api/types';
import { Button } from '@/ui/button';
import { ErrorNote } from '@/ui/feedback';
import { Text } from '@/ui/text';
import { colors } from '@/ui/theme';
import { writeMessage } from './describe';

interface ContactButtonsProps {
  patient: LostPerson['patient'];
  /** What the message is about. */
  reason: LostReason;
  /** The phone or WhatsApp was opened. Whether anyone got through is for the person to say. */
  onOpened: (action: Extract<FollowUpAction, 'called' | 'messaged'>) => void;
}

/** Calls the patient, or opens WhatsApp with a message ready to read and send. */
export function ContactButtons({ patient, reason, onOpened }: ContactButtonsProps) {
  const clinic = useClinic().data;
  const { phone, whatsappOk } = patient;
  const open = useMutation({
    networkMode: 'always',
    mutationFn: ({ url, problem }: { url: string; problem: string; action: 'called' | 'messaged' }) =>
      Linking.openURL(url).catch(() => {
        throw new ApiError('cannot_open', problem);
      }),
    onSuccess: (_, { action }) => onOpened(action),
  });
  if (!phone) return <Text color={colors.muted}>No mobile number is saved for this patient.</Text>;

  const call = () =>
    open.mutate({ url: `tel:${phone}`, problem: 'This phone cannot make calls.', action: 'called' });
  const message = () => {
    if (!clinic) return;
    const text = encodeURIComponent(writeMessage(patient, reason, clinic));
    const url = `whatsapp://send?phone=${phone.replace('+', '')}&text=${text}`;
    open.mutate({ url, problem: 'We could not find WhatsApp on this phone.', action: 'messaged' });
  };
  return (
    <>
      <Button label={`Call ${formatPhone(phone)}`} icon={Phone} onPress={call} />
      {whatsappOk ? (
        <Button label="Write on WhatsApp" kind="soft" icon={MessageCircle} disabled={!clinic} onPress={message} />
      ) : (
        <Text color={colors.muted}>This patient has not agreed to WhatsApp messages, so please call.</Text>
      )}
      <ErrorNote error={open.error} />
    </>
  );
}
