// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import { formatPhone, runsDesk } from '@clinic/shared';
import { useMutation } from '@tanstack/react-query';
import Constants from 'expo-constants';
import { useRouter } from 'expo-router';
import { Building2, LogOut, Phone, Stethoscope } from 'lucide-react-native';
import { Alert, StyleSheet } from 'react-native';
import { useLegalDocuments } from '@/api/queries';
import { brand } from '@/brand';
import { LegalRows } from '@/legal/legal-rows';
import { MyProfileHead } from '@/my/my-profile-head';
import { NotificationsRow } from '@/notifications/notification-rows';
import { useUnsent } from '@/offline/use-offline';
import { DeleteLogin } from '@/session/delete-login';
import { sessionStore } from '@/session/session-store';
import { usePermissions, useSession } from '@/session/use-session';
import { describeRoles } from '@/team/roles';
import { List, Row } from '@/ui/list';
import { ProfileHead } from '@/ui/profile-head';
import { Screen } from '@/ui/screen';
import { Text } from '@/ui/text';
import { colors } from '@/ui/theme';

export default function Account() {
  const router = useRouter();
  const session = useSession();
  const may = usePermissions();
  const legal = useLegalDocuments();
  const signOut = useMutation({ mutationFn: () => sessionStore.signOut() });
  const unsent = useUnsent().length;
  const confirmSignOut = () => {
    if (unsent === 0) return signOut.mutate();
    Alert.alert(
      unsent === 1 ? '1 change has not reached the clinic' : `${unsent} changes have not reached the clinic`,
      'They stay on this phone and are sent the next time you sign in here.',
      [
        { text: 'Stay signed in', style: 'cancel' },
        { text: 'Sign out', style: 'destructive', onPress: () => signOut.mutate() },
      ],
    );
  };
  if (!session) return null;
  const { user, audience } = session;
  const isStaff = audience === 'staff';
  return (
    <Screen title="Profile">
      {isStaff ? <ProfileHead name={user.name} status="Staff" /> : <MyProfileHead fallback={user.name} />}
      <List>
        <Row icon={Phone} title="Mobile number" detail={formatPhone(user.phone)} />
        {isStaff && <Row icon={Stethoscope} title="Role" detail={describeRoles(user)} />}
        {(!isStaff || runsDesk(user)) && <NotificationsRow />}
      </List>
      {may('settings.manage') && (
        <List>
          <Row
            icon={Building2}
            title="Clinic settings"
            detail="Prices, specialties and details"
            onPress={() => router.push('/clinic')}
          />
        </List>
      )}
      {legal.data && <LegalRows documents={legal.data} />}
      <List>
        <Row
          icon={LogOut}
          tone="danger"
          title={signOut.isPending ? 'Signing out' : 'Sign out'}
          disabled={signOut.isPending}
          onPress={confirmSignOut}
        />
      </List>
      {!isStaff && <DeleteLogin />}
      <Text variant="caption" color={colors.muted} style={styles.legal}>
        {brand.clinicName}, version {Constants.expoConfig?.version}
        {'\n'}© 2026 Ayush Ranjan Sinha. All rights reserved.
      </Text>
    </Screen>
  );
}

const styles = StyleSheet.create({ legal: { textAlign: 'center' } });
