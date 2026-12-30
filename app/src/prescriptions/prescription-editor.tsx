// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import { describeMedicine, type Medicine, type Prescription, uuidv7 } from '@clinic/shared';
import { useRouter } from 'expo-router';
import { Pill, Plus, TriangleAlert } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { useOperation } from '@/api/queries';
import type { Patient, Setup } from '@/api/types';
import { describePerson } from '@/patients/describe';
import { Avatar } from '@/ui/avatar';
import { Button } from '@/ui/button';
import { ErrorNote } from '@/ui/feedback';
import { Field } from '@/ui/field';
import { List, Row } from '@/ui/list';
import { useLeaveGuard } from '@/ui/use-leave-guard';
import { draftOf, EMPTY_MEDICINE, type MedicineDraft } from './medicine-draft';
import { MedicineForm } from './medicine-form';
import { PrescriptionSets } from './prescription-sets';

interface PrescriptionEditorProps {
  patient: Patient;
  visitId: string;
  setup: Setup;
  /** The visit's prescription so far. Saving replaces it. */
  current: Prescription | undefined;
}

export function PrescriptionEditor({ patient, visitId, setup, current: latest }: PrescriptionEditorProps) {
  const router = useRouter();
  // What this page was filled from. A newer one must be refused, not silently replaced.
  const [before] = useState(latest);
  const [id] = useState(() => uuidv7());
  const [items, setItems] = useState<Medicine[]>(before?.items ?? []);
  const [advice, setAdvice] = useState(before?.advice ?? '');
  /** The medicine being typed. Its place is the end of the list when it is new. */
  const [open, setOpen] = useState<{ index: number; draft: MedicineDraft } | null>(null);
  const [isSaved, setIsSaved] = useState(false);
  const issue = useOperation('issue_prescription');

  const hasChanges =
    JSON.stringify([items, advice.trim()]) !== JSON.stringify([before?.items ?? [], before?.advice ?? '']);
  useLeaveGuard(!isSaved && (hasChanges || (open !== null && open.draft !== EMPTY_MEDICINE)));

  // Leaving waits for a render, so the guard above is already off.
  useEffect(() => {
    if (isSaved) router.back();
  }, [isSaved, router]);

  const heading = (
    <List>
      <Row leading={<Avatar name={patient.fullName} />} title={patient.fullName} detail={describePerson(patient)} />
      {patient.allergies.length > 0 && (
        <Row icon={TriangleAlert} tone="danger" title={`Allergic to ${patient.allergies.join(', ')}`} />
      )}
    </List>
  );

  if (open) {
    const { index, draft } = open;
    const close = (changed: Medicine[]) => {
      setItems(changed);
      setOpen(null);
    };
    return (
      <>
        {heading}
        <MedicineForm
          draft={draft}
          isNew={index === items.length}
          usual={setup.usualMedicines}
          onChange={(changed) => setOpen({ index, draft: changed })}
          onSave={(medicine) => close([...items.slice(0, index), medicine, ...items.slice(index + 1)])}
          onRemove={() => close(items.filter((_, at) => at !== index))}
          onCancel={() => setOpen(null)}
        />
      </>
    );
  }

  /** A set never doubles a medicine that is already here. */
  const addSet = (more: Medicine[]) => {
    const present = new Set(items.map(({ name }) => name.toLowerCase()));
    setItems([...items, ...more.filter(({ name }) => !present.has(name.toLowerCase()))]);
  };
  const submit = () =>
    issue.mutate(
      { id, patientId: patient.id, visitId, items, advice: advice.trim() || null, replacesId: before?.id ?? null },
      { onSuccess: () => setIsSaved(true) },
    );
  return (
    <>
      {heading}
      {items.length > 0 && (
        <List>
          {items.map((medicine, index) => (
            <Row
              key={index}
              icon={Pill}
              title={medicine.name}
              detail={describeMedicine(medicine)}
              onPress={() => setOpen({ index, draft: draftOf(medicine) })}
            />
          ))}
        </List>
      )}
      <Button
        label="Add a medicine"
        kind={items.length > 0 ? 'soft' : 'accent'}
        icon={Plus}
        onPress={() => setOpen({ index: items.length, draft: EMPTY_MEDICINE })}
      />
      <PrescriptionSets sets={setup.prescriptionSets} items={items} onAdd={addSet} />
      <Field
        multiline
        label="Advice"
        hint="Printed below the medicines."
        autoCapitalize="sentences"
        maxLength={2000}
        value={advice}
        onChangeText={setAdvice}
      />
      <ErrorNote error={issue.error} />
      <Button
        label={before?.items.length ? 'Save the new prescription' : 'Save prescription'}
        busy={issue.isPending}
        disabled={items.length === 0 || !hasChanges}
        onPress={submit}
      />
    </>
  );
}
