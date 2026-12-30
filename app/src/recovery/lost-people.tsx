// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import { useRouter } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import type { LostPerson } from '@/api/types';
import { Avatar } from '@/ui/avatar';
import { Button } from '@/ui/button';
import { List, Row } from '@/ui/list';
import { Text } from '@/ui/text';
import { colors, space } from '@/ui/theme';
import { describeFollowUp, describeReason } from './describe';

/** More at once would only slow the page down. */
const PAGE = 30;

/** Patients under a heading, with why each is there. Renders nothing for an empty list. */
export function LostPeople({ title, people, today }: { title: string; people: LostPerson[]; today: string }) {
  const router = useRouter();
  const [shown, setShown] = useState(PAGE);
  if (people.length === 0) return null;
  return (
    <View style={styles.section}>
      <View style={styles.heading}>
        <Text variant="heading">{title}</Text>
        <Text variant="heading" color={colors.soft}>{people.length}</Text>
      </View>
      <List>
        {people.slice(0, shown).map((person) => (
          <Row
            key={person.patient.id}
            leading={<Avatar name={person.patient.fullName} />}
            title={person.patient.fullName}
            detail={describe(person, today)}
            onPress={() => router.push({ pathname: '/patients/[id]/follow-up', params: { id: person.patient.id } })}
          />
        ))}
      </List>
      {people.length > shown && <Button label="Show more" kind="soft" onPress={() => setShown(shown + PAGE)} />}
    </View>
  );
}

function describe({ reasons, standing, lastFollowUp }: LostPerson, today: string): string {
  if (standing === 'contacted' && lastFollowUp) {
    const { title, detail } = describeFollowUp(lastFollowUp, today);
    return `${title} · ${detail}`;
  }
  return reasons.map((reason) => describeReason(reason, today).title).join(' · ');
}

const styles = StyleSheet.create({
  section: { gap: space.md },
  heading: { flexDirection: 'row', gap: space.sm },
});
