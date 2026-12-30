// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import { MAX_LOGO_MB } from '@clinic/shared';
import { useMutation } from '@tanstack/react-query';
import { Image as ImageIcon } from 'lucide-react-native';
import { Alert, Image, StyleSheet, View } from 'react-native';
import { useClinic, useLogo, useOperation } from '@/api/queries';
import { choosePhoto, discard } from '@/files/pick';
import { useUpload } from '@/files/use-upload';
import { Button } from '@/ui/button';
import { ErrorNote, Pending } from '@/ui/feedback';
import { Screen } from '@/ui/screen';
import { Text } from '@/ui/text';
import { colors, radius, space } from '@/ui/theme';

export default function LogoScreen() {
  const clinic = useClinic();
  const logo = useLogo();
  const upload = useUpload('/v1/clinic/logo', MAX_LOGO_MB);
  const remove = useOperation('remove_logo');
  const change = useMutation({
    networkMode: 'always',
    mutationFn: async () => {
      const file = await choosePhoto();
      if (file) await upload.mutateAsync({ file }).finally(() => discard(file));
    },
  });
  const hasLogo = Boolean(clinic.data?.logoId);
  const isBusy = change.isPending || remove.isPending;
  const confirmRemoving = () =>
    Alert.alert('Remove the logo?', "Printed pages will show only the clinic's name.", [
      { text: 'Keep it', style: 'cancel' },
      { text: 'Remove', style: 'destructive', onPress: () => remove.mutate({}) },
    ]);
  return (
    <Screen back title="Logo">
      <Text color={colors.muted}>It shows when people sign in, and at the top of prescriptions and bills.</Text>
      {hasLogo && !logo.data && <Pending error={logo.error} onRetry={() => void logo.refetch()} />}
      {logo.data && (
        <View style={styles.frame}>
          <Image source={{ uri: logo.data }} accessibilityLabel="The clinic's logo" resizeMode="contain" style={styles.logo} />
        </View>
      )}
      <ErrorNote error={change.error ?? remove.error} />
      <Button
        label={hasLogo ? 'Choose another logo' : 'Choose a logo'}
        icon={ImageIcon}
        busy={upload.isPending}
        disabled={isBusy}
        onPress={() => change.mutate()}
      />
      {hasLogo && <Button label="Remove logo" kind="danger" disabled={isBusy} onPress={confirmRemoving} />}
    </Screen>
  );
}

const styles = StyleSheet.create({
  frame: { backgroundColor: colors.raised, borderRadius: radius.lg, padding: space.xl },
  logo: { width: '100%', height: 140 },
});
