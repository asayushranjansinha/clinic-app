// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import { uuidv7 } from '@clinic/shared';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useRef } from 'react';
import { sessionStore } from '@/session/session-store';
import { request } from './client';
import type { AuditEntry, Clinic, Doctor, LegalDocument, Patient, StaffMember } from './types';

export const useClinic = () => useQuery({ queryKey: ['clinic'], queryFn: () => request<Clinic>('/v1/clinic') });

export const useLegalDocuments = () =>
  useQuery({
    queryKey: ['legal'],
    queryFn: async () => (await request<{ documents: LegalDocument[] }>('/v1/legal')).documents,
  });

export const useStaff = () =>
  useQuery({
    queryKey: ['staff'],
    queryFn: async () => (await sessionStore.call<{ staff: StaffMember[] }>('/v1/staff')).staff,
  });

/** Doctors with their hours. `today` is the clinic's date, which may differ from the phone's. */
export const useDoctors = () =>
  useQuery({
    queryKey: ['doctors'],
    queryFn: () => sessionStore.call<{ today: string; doctors: Doctor[] }>('/v1/doctors'),
  });

/** Finds patients by name or number. Without any text, the newest ones. */
export const usePatientSearch = (text: string) =>
  useQuery({
    queryKey: ['patients', 'search', text],
    queryFn: () =>
      sessionStore.call<{ patients: Patient[]; more: boolean }>('/v1/patients/search', {
        method: 'POST',
        body: { text },
      }),
    // The last results stay on screen while the next ones load.
    placeholderData: keepPreviousData,
  });

export const usePatient = (id: string) =>
  useQuery({
    queryKey: ['patients', id],
    queryFn: () => sessionStore.call<{ patient: Patient; sameNumber: Patient[] }>(`/v1/patients/${id}`),
  });

export const useAuditLog = () =>
  useQuery({
    queryKey: ['audit'],
    queryFn: async () => (await sessionStore.call<{ entries: AuditEntry[] }>('/v1/audit')).entries,
  });

/**
 * Sends one kind of change. The request id is kept until the server answers, so
 * tapping Save again after a timeout cannot save twice.
 */
export function useOperation<Input extends object>(type: string) {
  const client = useQueryClient();
  const pending = useRef<{ id: string; input: string } | null>(null);
  return useMutation({
    mutationFn: async (input: Input) => {
      const fingerprint = JSON.stringify(input);
      if (pending.current?.input !== fingerprint) pending.current = { id: uuidv7(), input: fingerprint };
      const body = { id: pending.current.id, type, input };
      const reply = await sessionStore.call<{ result: unknown }>('/v1/operations', { method: 'POST', body });
      pending.current = null;
      return reply.result;
    },
    onSettled: () => client.invalidateQueries(),
  });
}
