// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import { addDays, uuidv7 } from '@clinic/shared';
import { useRouter } from 'expo-router';
import { TriangleAlert } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { useOperation } from '@/api/queries';
import type { Patient, PatientRecord, Setup, Visit } from '@/api/types';
import { describePerson } from '@/patients/describe';
import { useSession } from '@/session/use-session';
import { Avatar } from '@/ui/avatar';
import { Button } from '@/ui/button';
import { ErrorNote, NotSaved } from '@/ui/feedback';
import { Field } from '@/ui/field';
import { List, Row } from '@/ui/list';
import { useLeaveGuard } from '@/ui/use-leave-guard';
import { FormFields } from './form-fields';
import { ReturnDay } from './return-day';
import { contentOf, draftOf, type VisitDraft } from './visit-draft';
import { WorkPicker } from './work-picker';

interface VisitEditorProps {
  patient: Patient;
  record: PatientRecord;
  setup: Setup;
  appointmentId: string | null;
  /** Notes saved earlier, when these are being continued or corrected. */
  visit: Visit | undefined;
}

export function VisitEditor({ patient, record, setup, appointmentId, visit: latest }: VisitEditorProps) {
  const router = useRouter();
  const specialty = useSession()?.user.specialty;
  // The notes this page was filled from. Newer ones must be refused, not silently overwritten.
  const [visit] = useState(latest);
  const [id] = useState(() => visit?.id ?? uuidv7());
  const [start] = useState(() => draftOf(visit));
  const [draft, setDraft] = useState(start);
  const [saved, setSaved] = useState<'draft' | 'finished' | null>(null);
  const save = useOperation('save_visit');

  const { today, treatments } = record;
  const fields = visit?.fields ?? setup.fields;
  const content = contentOf(draft, fields);
  const change = (changes: Partial<VisitDraft>) => setDraft((current) => ({ ...current, ...changes }));
  useLeaveGuard(saved === null && JSON.stringify(draft) !== JSON.stringify(start));

  // Leaving waits for a render, so the guard above is already off.
  useEffect(() => {
    if (saved === 'draft') router.back();
    if (saved === 'finished') {
      router.replace({ pathname: '/patients/[id]/visits/[visitId]', params: { id: patient.id, visitId: id } });
    }
  }, [saved, router, patient.id, id]);

  const chooseWork = (work: Record<string, string>) => {
    // An unfinished treatment suggests its own next day, so nobody leaves without one.
    const gaps = treatments
      .filter((one) => work[one.id] !== undefined && one.sessionsDone + 1 < one.sessionsPlanned)
      .flatMap(({ gapDays }) => gapDays ?? []);
    const suggestion = gaps.length > 0 ? addDays(today, Math.min(...gaps)) : null;
    change({ work, ...(draft.returnBy === null && suggestion && { returnBy: suggestion }) });
  };
  const submit = (finish: boolean) =>
    save.mutate(
      { id, version: visit?.version ?? 0, patientId: patient.id, appointmentId, ...content, finish },
      { onSuccess: () => setSaved(finish || visit?.finished ? 'finished' : 'draft') },
    );

  const workable = treatments.filter(
    (one) => (one.status === 'active' && one.specialty === specialty) || start.work[one.id] !== undefined,
  );
  return (
    <>
      <List>
        <Row leading={<Avatar name={patient.fullName} />} title={patient.fullName} detail={describePerson(patient)} />
        {patient.allergies.length > 0 && (
          <Row icon={TriangleAlert} tone="danger" title={`Allergic to ${patient.allergies.join(', ')}`} />
        )}
      </List>
      {record.incomplete && <NotSaved what="Earlier notes and treatments are" />}
      {workable.length > 0 && <WorkPicker treatments={workable} work={draft.work} onChange={chooseWork} />}
      <FormFields fields={fields} draft={draft} today={today} onChange={change} />
      <Field
        multiline
        label="Advice for the patient"
        hint="Written for the patient to read."
        autoCapitalize="sentences"
        maxLength={5000}
        value={draft.patientSummary}
        onChangeText={(patientSummary) => change({ patientSummary })}
      />
      <Field
        multiline
        label="Private notes"
        hint="Only doctors can see these."
        autoCapitalize="sentences"
        maxLength={5000}
        value={draft.notes}
        onChangeText={(notes) => change({ notes })}
      />
      <ReturnDay value={draft.returnBy} today={today} onChange={(returnBy) => change({ returnBy })} />
      <ErrorNote error={save.error} />
      <Button
        label={visit?.finished ? 'Save changes' : 'Finish visit'}
        busy={save.isPending}
        disabled={!content}
        onPress={() => submit(true)}
      />
      {!visit?.finished && (
        <Button label="Save for now" kind="soft" disabled={!content || save.isPending} onPress={() => submit(false)} />
      )}
    </>
  );
}
