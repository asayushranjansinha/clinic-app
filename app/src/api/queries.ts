// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import { uuidv7 } from '@clinic/shared';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useRef } from 'react';
import { sessionStore } from '@/session/session-store';
import { request } from './client';
import type {
  Account,
  Appointment,
  AuditEntry,
  CashDay,
  Clinic,
  ClinicSettings,
  Collections,
  Doctor,
  LegalDocument,
  OpenSession,
  Patient,
  PatientRecord,
  PricedService,
  Setup,
  StaffMember,
} from './types';

export const useClinic = () => useQuery({ queryKey: ['clinic'], queryFn: () => request<Clinic>('/v1/clinic') });

export const useClinicSettings = () =>
  useQuery({
    queryKey: ['clinic', 'settings'],
    queryFn: () => sessionStore.call<ClinicSettings>('/v1/clinic/settings'),
  });

/** The clinic's price list, including what it no longer offers. */
export const useServices = () =>
  useQuery({
    queryKey: ['services'],
    queryFn: async () => (await sessionStore.call<{ services: PricedService[] }>('/v1/services')).services,
  });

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

/** Other phones change the day too, so the open page asks again this often. */
const DAY_REFRESH_MS = 15_000;

/** Everyone expected or seen on a date. Without one, on the clinic's today. */
export const useDay = (date: string | null) =>
  useQuery({
    queryKey: ['appointments', 'day', date],
    queryFn: () =>
      sessionStore.call<{ today: string; date: string; appointments: Appointment[] }>(
        date ? `/v1/appointments?date=${date}` : '/v1/appointments',
      ),
    refetchInterval: DAY_REFRESH_MS,
  });

export const useAppointment = (id: string) =>
  useQuery({
    queryKey: ['appointments', id],
    queryFn: () => sessionStore.call<{ today: string; appointment: Appointment }>(`/v1/appointments/${id}`),
    refetchInterval: DAY_REFRESH_MS,
  });

export const usePatientVisits = (patientId: string) =>
  useQuery({
    queryKey: ['appointments', 'patient', patientId],
    queryFn: () =>
      sessionStore.call<{ today: string; appointments: Appointment[] }>(`/v1/patients/${patientId}/appointments`),
  });

export const useOpenSessions = (doctorId: string, date: string) =>
  useQuery({
    queryKey: ['slots', doctorId, date],
    queryFn: async () =>
      (await sessionStore.call<{ sessions: OpenSession[] }>(`/v1/slots?doctorId=${doctorId}&date=${date}`)).sessions,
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

/** Everything doctors recorded about a patient. Refused to anyone else. */
export const useRecord = (patientId: string) =>
  useQuery({
    queryKey: ['record', patientId],
    queryFn: () => sessionStore.call<PatientRecord>(`/v1/patients/${patientId}/record`),
  });

export const useSetup = () =>
  useQuery({ queryKey: ['setup'], queryFn: () => sessionStore.call<Setup>('/v1/setup') });

/** A patient's bills, payments and what is left to pay. */
export const useAccount = (patientId: string) =>
  useQuery({
    queryKey: ['account', patientId],
    queryFn: () => sessionStore.call<Account>(`/v1/patients/${patientId}/account`),
  });

/** Cash in the drawer on a date. Without one, on the clinic's today. */
export const useCashDay = (date: string | null) =>
  useQuery({
    queryKey: ['cash', date],
    queryFn: () => sessionStore.call<CashDay>(date ? `/v1/cash?date=${date}` : '/v1/cash'),
  });

export const useCollections = (date: string | null) =>
  useQuery({
    queryKey: ['collections', date],
    queryFn: () =>
      sessionStore.call<Collections>(date ? `/v1/reports/collections?date=${date}` : '/v1/reports/collections'),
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
export function useOperation<Input extends object, Result = unknown>(type: string) {
  const client = useQueryClient();
  const pending = useRef<{ id: string; input: string } | null>(null);
  return useMutation({
    mutationFn: async (input: Input) => {
      const fingerprint = JSON.stringify(input);
      if (pending.current?.input !== fingerprint) pending.current = { id: uuidv7(), input: fingerprint };
      const body = { id: pending.current.id, type, input };
      const reply = await sessionStore.call<{ result: Result }>('/v1/operations', { method: 'POST', body });
      pending.current = null;
      return reply.result;
    },
    onSettled: () => client.invalidateQueries(),
  });
}
