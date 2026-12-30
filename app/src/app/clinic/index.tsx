// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import { specialtyName } from '@clinic/shared';
import { useRouter } from 'expo-router';
import { Building2, Image as ImageIcon, IndianRupee, Stethoscope } from 'lucide-react-native';
import { useClinicSettings } from '@/api/queries';
import { Pending } from '@/ui/feedback';
import { List, Row } from '@/ui/list';
import { Screen } from '@/ui/screen';

export default function ClinicSettingsScreen() {
  const router = useRouter();
  const { data: clinic, error, refetch } = useClinicSettings();
  return (
    <Screen back title="Clinic settings">
      {clinic ? (
        <List>
          <Row
            icon={IndianRupee}
            title="Services and prices"
            detail="What bills and treatments use"
            onPress={() => router.push('/clinic/services')}
          />
          <Row
            icon={Stethoscope}
            title="Specialties"
            detail={clinic.specialties.map(specialtyName).join(', ')}
            onPress={() => router.push('/clinic/specialties')}
          />
          <Row
            icon={Building2}
            title="Clinic details"
            detail={clinic.name}
            onPress={() => router.push('/clinic/details')}
          />
          <Row
            icon={ImageIcon}
            title="Logo"
            detail={clinic.logoId ? 'Shown in the app and on printed pages' : 'None yet'}
            onPress={() => router.push('/clinic/logo')}
          />
        </List>
      ) : (
        <Pending error={error} onRetry={() => void refetch()} />
      )}
    </Screen>
  );
}
