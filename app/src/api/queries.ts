// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef } from 'react';
import { brand } from '@/brand';
import { type OfflineInputs, worksOffline } from '@/offline/changes';
import { outbox } from '@/offline/outbox';
import {
  nameOf,
  read,
  readAccount,
  readAppointment,
  readClinic,
  readDay,
  readDoctors,
  readLatestPrescription,
  readLogo,
  readPatient,
  readPatientVisits,
  readRecord,
  readSlots,
  searchPatients,
} from '@/offline/reads';
import { sessionStore } from '@/session/session-store';
import { requestWhenReached } from './client';
import { useSendOnce } from './use-send-once';
import type {
  AccessPage,
  AuditEntry,
  CashDay,
  ClinicSettings,
  Collections,
  LegalDocument,
  PatientRecovery,
  PricedService,
  Recovery,
  Requests,
  Setup,
  StaffMember,
} from './types';

export const useClinic = () => useQuery({ queryKey: ['clinic'], queryFn: readClinic });

/** What the owner called the clinic, or the app's own name until the clinic has answered. */
export const useClinicName = () => useClinic().data?.name ?? brand.clinicName;

/** The clinic's logo as a data URL. Nothing when there is none. */
export function useLogo() {
  const id = useClinic().data?.logoId ?? null;
  return useQuery({ queryKey: ['logo', id], queryFn: () => readLogo(id!), enabled: id !== null, staleTime: Infinity });
}

export const useClinicSettings = () =>
  useQuery({
    queryKey: ['clinic', 'settings'],
    queryFn: () => sessionStore.call<ClinicSettings>('/v1/clinic/settings'),
  });

/** The clinic's price list, including what it no longer offers. */
export const useServices = () =>
  useQuery({
    queryKey: ['services'],
    queryFn: async () => (await read<{ services: PricedService[] }>('/v1/services')).services,
  });

export const useLegalDocuments = () =>
  useQuery({
    queryKey: ['legal'],
    queryFn: async () => (await requestWhenReached<{ documents: LegalDocument[] }>('/v1/legal')).documents,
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
    queryFn: readDoctors,
  });

/** Other phones change the day too, so the open page asks again this often. */
const DAY_REFRESH_MS = 15_000;
const REQUESTS_REFRESH_MS = 60_000;

/** Everyone expected or seen on a date. Without one, on the clinic's today. */
export const useDay = (date: string | null) =>
  useQuery({
    queryKey: ['appointments', 'day', date],
    queryFn: () => readDay(date),
    refetchInterval: DAY_REFRESH_MS,
  });

export const useAppointment = (id: string) =>
  useQuery({
    queryKey: ['appointments', id],
    queryFn: () => readAppointment(id),
    refetchInterval: DAY_REFRESH_MS,
  });

export const usePatientVisits = (patientId: string) =>
  useQuery({
    queryKey: ['appointments', 'patient', patientId],
    queryFn: () => readPatientVisits(patientId),
  });

/** What can be booked with a doctor on a date. Asks nothing until there is a doctor. */
export const useOpenSessions = (doctorId: string | null, date: string) =>
  useQuery({
    queryKey: ['slots', doctorId, date],
    queryFn: () => readSlots(doctorId!, date),
    enabled: doctorId !== null,
  });

/** Finds patients by name or number. Without any text, the newest ones. */
export const usePatientSearch = (text: string) =>
  useQuery({
    queryKey: ['patients', 'search', text],
    queryFn: () => searchPatients(text),
    // The last results stay on screen while the next ones load.
    placeholderData: keepPreviousData,
  });

export const usePatient = (id: string) =>
  useQuery({
    queryKey: ['patients', id],
    queryFn: () => readPatient(id),
  });

/** Everything doctors recorded about a patient. Refused to anyone else. */
export const useRecord = (patientId: string) =>
  useQuery({
    queryKey: ['record', patientId],
    queryFn: () => readRecord(patientId),
  });

/** Who can open a patient's record in the app, and which records may be the same patient. */
export const useAccess = (patientId: string) =>
  useQuery({
    queryKey: ['access', patientId],
    queryFn: () => sessionStore.call<AccessPage>(`/v1/patients/${patientId}/access`),
  });

/** What people asked for in the app and nobody has answered yet. */
export const useRequests = () =>
  useQuery({
    queryKey: ['requests'],
    queryFn: () => sessionStore.call<Requests>('/v1/requests'),
    refetchInterval: REQUESTS_REFRESH_MS,
  });

export const useLatestPrescription = (patientId: string) =>
  useQuery({
    queryKey: ['prescription', patientId],
    queryFn: () => readLatestPrescription(patientId),
  });

export const useSetup = () =>
  useQuery({ queryKey: ['setup'], queryFn: () => read<Setup>('/v1/setup') });

/** A patient's bills, payments and what is left to pay. */
export const useAccount = (patientId: string) =>
  useQuery({
    queryKey: ['account', patientId],
    queryFn: () => readAccount(patientId),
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

/** Patients who dropped out, and what getting in touch led to. */
export const useRecovery = () =>
  useQuery({
    queryKey: ['recovery'],
    queryFn: () => sessionStore.call<Recovery>('/v1/recovery'),
  });

export const usePatientRecovery = (patientId: string) =>
  useQuery({
    queryKey: ['recovery', patientId],
    queryFn: () => sessionStore.call<PatientRecovery>(`/v1/patients/${patientId}/recovery`),
  });

/** How many login codes the clinic sent in the last day, and how many it may. */
export const useCodeUsage = () =>
  useQuery({
    queryKey: ['code-usage'],
    queryFn: () => sessionStore.call<{ sent: number; limit: number }>('/v1/auth/code-usage'),
  });

export const useAuditLog = () =>
  useQuery({
    queryKey: ['audit'],
    queryFn: async () => (await sessionStore.call<{ entries: AuditEntry[] }>('/v1/audit')).entries,
  });

/**
 * Sends one kind of change. Those that work offline are kept on the phone until the
 * server has them. The rest need the server's answer.
 */
export function useOperation<Input extends object, Result = unknown>(type: string) {
  const client = useQueryClient();
  const send = useSendOnce('/v1/operations');
  const isMounted = useRef(true);
  useEffect(() => {
    isMounted.current = true;
    return () => {
      isMounted.current = false;
    };
  }, []);

  const sendNow = async (input: Input): Promise<Result> => {
    await outbox.sendFirst();
    return send<Result>(type, input);
  };

  return useMutation({
    mutationFn: async (input: Input): Promise<Result> => {
      if (!worksOffline(type)) return sendNow(input);
      const change = input as unknown as OfflineInputs[typeof type];
      await outbox.add(type, change, { about: nameOf(type, change), isWatched: () => isMounted.current });
      // The answer may come much later, so no screen may count on what is in it.
      return undefined as Result;
    },
    onSettled: () => client.invalidateQueries(),
  });
}
