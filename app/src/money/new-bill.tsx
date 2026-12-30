// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import { formatMoney, parseMoney, specialtyName, uuidv7 } from '@clinic/shared';
import { useRouter } from 'expo-router';
import { Minus, Plus } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useOperation } from '@/api/queries';
import type { Account, PricedService } from '@/api/types';
import { usePermissions } from '@/session/use-session';
import { Button } from '@/ui/button';
import { Choice, FilterBar } from '@/ui/choice';
import { ErrorNote } from '@/ui/feedback';
import { Field } from '@/ui/field';
import { List, Row } from '@/ui/list';
import { Text } from '@/ui/text';
import { colors, radius, space } from '@/ui/theme';

const MAX_QUANTITY = 99;

interface NewBillProps {
  patientId: string;
  unbilled: Account['unbilled'];
  /** What the clinic offers now. */
  services: PricedService[];
}

export function NewBill({ patientId, unbilled, services }: NewBillProps) {
  const router = useRouter();
  const may = usePermissions();
  const [id] = useState(() => uuidv7());
  const specialties = [...new Set(services.map((service) => service.specialty))];
  const [specialty, setSpecialty] = useState(specialties[0] ?? '');
  const [treatments, setTreatments] = useState<string[]>([]);
  /** How many of each service, by its id. */
  const [quantities, setQuantities] = useState<Record<string, number>>({});
  const [typedDiscount, setTypedDiscount] = useState('');
  const add = useOperation<object, { id: string }>('add_bill');

  const setQuantity = (serviceId: string, quantity: number) => {
    const { [serviceId]: _, ...others } = quantities;
    setQuantities(quantity > 0 ? { ...others, [serviceId]: Math.min(quantity, MAX_QUANTITY) } : others);
  };
  const toggleTreatment = (treatmentId: string) =>
    setTreatments(
      treatments.includes(treatmentId) ? treatments.filter((one) => one !== treatmentId) : [...treatments, treatmentId],
    );

  const chosenServices = services.filter((service) => quantities[service.id]);
  const chosenTreatments = unbilled.filter((treatment) => treatments.includes(treatment.id));
  const full =
    chosenServices.reduce((sum, { id: key, price }) => sum + price * quantities[key]!, 0) +
    chosenTreatments.reduce((sum, { price }) => sum + price, 0);
  const discount = typedDiscount.trim() === '' ? 0 : parseMoney(typedDiscount);
  const isDiscountWrong = discount === null || discount > full;
  const isEmpty = chosenServices.length + chosenTreatments.length === 0;

  const save = () =>
    add.mutate(
      {
        id,
        patientId,
        lines: [
          ...chosenTreatments.map((treatment) => ({ kind: 'treatment', treatmentId: treatment.id })),
          ...chosenServices.map((service) => ({ kind: 'service', serviceId: service.id, quantity: quantities[service.id] })),
        ],
        discount,
        expectedTotal: full - (discount ?? 0),
      },
      {
        onSuccess: () =>
          router.replace({ pathname: '/patients/[id]/money/bills/[billId]', params: { id: patientId, billId: id } }),
      },
    );

  return (
    <>
      {unbilled.length > 0 && (
        <Choice
          label="Treatments without a bill"
          multiple
          options={unbilled.map(({ id: value, title }) => ({ value, label: title }))}
          selected={treatments}
          onToggle={toggleTreatment}
        />
      )}
      {specialties.length > 1 && (
        <FilterBar
          label="Specialty"
          options={specialties.map((value) => ({ value, label: specialtyName(value) }))}
          selected={specialty}
          onSelect={setSpecialty}
        />
      )}
      <Choice
        label="Services"
        multiple
        options={services.filter((one) => one.specialty === specialty).map(({ id: value, title }) => ({ value, label: title }))}
        selected={Object.keys(quantities)}
        onToggle={(serviceId) => setQuantity(serviceId, quantities[serviceId] ? 0 : 1)}
      />
      {!isEmpty && (
        <>
          <List>
            {chosenTreatments.map(({ id: key, title, price }) => (
              <Row key={key} title={title} detail="Whole treatment" trailing={<Text variant="label">{formatMoney(price)}</Text>} />
            ))}
            {chosenServices.map(({ id: key, title, price }) => (
              <Row
                key={key}
                title={title}
                detail={formatMoney(price * quantities[key]!)}
                trailing={<Stepper name={title} value={quantities[key]!} onChange={(quantity) => setQuantity(key, quantity)} />}
              />
            ))}
          </List>
          {may('payments.adjust') && (
            <Field
              label="Discount"
              prefix="₹"
              hint="Leave it empty for none."
              keyboardType="decimal-pad"
              value={typedDiscount}
              onChangeText={setTypedDiscount}
              {...(isDiscountWrong && { problem: 'Please check this amount.' })}
            />
          )}
          <View accessible style={styles.total}>
            <Text variant="heading">Total</Text>
            <Text variant="title">{isDiscountWrong ? '–' : formatMoney(full - discount)}</Text>
          </View>
        </>
      )}
      <ErrorNote error={add.error} />
      <Button label="Save the bill" busy={add.isPending} disabled={isEmpty || isDiscountWrong} onPress={save} />
    </>
  );
}

function Stepper({ name, value, onChange }: { name: string; value: number; onChange: (value: number) => void }) {
  return (
    <View style={styles.stepper}>
      <Pressable accessibilityRole="button" accessibilityLabel={`One less ${name}`} onPress={() => onChange(value - 1)} style={styles.step}>
        <Minus size={18} color={colors.ink} />
      </Pressable>
      <Text variant="label" style={styles.quantity}>{value}</Text>
      <Pressable accessibilityRole="button" accessibilityLabel={`One more ${name}`} onPress={() => onChange(value + 1)} style={styles.step}>
        <Plus size={18} color={colors.ink} />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  total: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  stepper: { flexDirection: 'row', alignItems: 'center', backgroundColor: colors.raised, borderRadius: radius.pill },
  step: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  quantity: { minWidth: 22, textAlign: 'center' },
});
