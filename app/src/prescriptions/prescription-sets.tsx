// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import { type Medicine, uuidv7 } from '@clinic/shared';
import { useState } from 'react';
import { Alert, StyleSheet, View } from 'react-native';
import { useOperation } from '@/api/queries';
import type { PrescriptionSet } from '@/api/types';
import { Button } from '@/ui/button';
import { ErrorNote } from '@/ui/feedback';
import { Field } from '@/ui/field';
import { List, Row } from '@/ui/list';
import { Text } from '@/ui/text';
import { colors, space } from '@/ui/theme';

interface PrescriptionSetsProps {
  sets: PrescriptionSet[];
  /** The prescription so far, which can be kept as a new set. */
  items: Medicine[];
  onAdd: (items: Medicine[]) => void;
}

/** Medicines the doctor often gives together, added with one tap. */
export function PrescriptionSets({ sets, items, onAdd }: PrescriptionSetsProps) {
  const [name, setName] = useState<string | null>(null);
  const [isManaging, setIsManaging] = useState(false);
  const save = useOperation('add_prescription_set');
  const remove = useOperation('remove_prescription_set');
  const confirmRemoval = ({ id, name: title }: PrescriptionSet) =>
    Alert.alert(`Remove "${title}"?`, 'Prescriptions you already wrote stay as they are.', [
      { text: 'Keep it', style: 'cancel' },
      { text: 'Remove', style: 'destructive', onPress: () => remove.mutate({ id }) },
    ]);

  if (sets.length === 0 && items.length === 0) return null;
  return (
    <View style={styles.section}>
      {sets.length > 0 && (
        <>
          <View style={styles.head}>
            <Text variant="heading">Your sets</Text>
            <Button compact label={isManaging ? 'Done' : 'Edit'} kind="quiet" onPress={() => setIsManaging(!isManaging)} />
          </View>
          <List>
            {sets.map((set) => (
              <Row
                key={set.id}
                title={set.name}
                detail={set.items.map((item) => item.name).join(', ')}
                {...(isManaging
                  ? {
                      trailing: (
                        <Button
                          compact
                          label="Remove"
                          kind="danger"
                          disabled={remove.isPending}
                          onPress={() => confirmRemoval(set)}
                        />
                      ),
                    }
                  : { onPress: () => onAdd(set.items) })}
              />
            ))}
          </List>
          <ErrorNote error={remove.error} />
        </>
      )}
      {items.length > 0 && name === null && (
        <Button label="Keep these medicines as a set" kind="soft" onPress={() => setName('')} />
      )}
      {name !== null && (
        <>
          <Field
            autoFocus
            label="Name of the set"
            hint="Such as Fever or Back pain. Only you see it."
            autoCapitalize="sentences"
            maxLength={60}
            value={name}
            onChangeText={setName}
          />
          <ErrorNote error={save.error} />
          <View style={styles.actions}>
            <Button compact label="Cancel" kind="soft" onPress={() => setName(null)} style={styles.action} />
            <Button
              compact
              label="Save set"
              busy={save.isPending}
              disabled={!name.trim() || items.length === 0}
              onPress={() =>
                save.mutate({ id: uuidv7(), name: name.trim(), items }, { onSuccess: () => setName(null) })
              }
              style={styles.action}
            />
          </View>
        </>
      )}
      {sets.length === 0 && name === null && (
        <Text variant="caption" color={colors.muted}>Next time you can add them all with one tap.</Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  section: { gap: space.md },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  actions: { flexDirection: 'row', gap: space.sm },
  action: { flex: 1 },
});
