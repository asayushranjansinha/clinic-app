// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import { useQuery } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { Files, HeartPulse, IndianRupee, Stethoscope } from 'lucide-react-native';
import { describeHistory } from '@/clinical/describe';
import { describeBalance } from '@/money/describe';
import { phoneClock } from '@/offline/phone-clock';
import { List, Row } from '@/ui/list';
import { myAccount, myFiles, myHistory } from './queries';
import type { Person } from './types';

/** The ways into what the clinic keeps about one person. */
export function RecordLinks({ person: { id, confirmed } }: { person: Person }) {
  const router = useRouter();
  const account = useQuery({ ...myAccount(id), enabled: confirmed }).data;
  const files = useQuery(myFiles(id)).data;
  const history = useQuery(myHistory(id)).data;
  const params = { id };
  return (
    <List>
      {confirmed && (
        <>
          <Row
            icon={Stethoscope}
            title="Treatments and visits"
            detail="With advice and prescriptions"
            onPress={() => router.push({ pathname: '/my/people/[id]/care', params })}
          />
          <Row
            icon={IndianRupee}
            title="Bills and payments"
            {...(account && { detail: describeBalance(account) })}
            onPress={() => router.push({ pathname: '/my/people/[id]/money', params })}
          />
        </>
      )}
      <Row
        icon={Files}
        title="Reports and photos"
        {...(files && { detail: files.length === 0 ? 'None yet' : files.length === 1 ? '1 file' : `${files.length} files` })}
        onPress={() => router.push({ pathname: '/my/people/[id]/files', params })}
      />
      {/* Missing while the clinic knows more about this person than this login may see. */}
      {history && (
        <Row
          icon={HeartPulse}
          title="Medical history"
          detail={describeHistory(history, history.savedOn, phoneClock().today)}
          onPress={() => router.push({ pathname: '/my/people/[id]/history', params })}
        />
      )}
    </List>
  );
}
