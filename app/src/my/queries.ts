// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import { queryOptions, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { OpenSession } from '@/api/types';
import { useSendOnce } from '@/api/use-send-once';
import { read } from '@/offline/reads';
import { sessionStore } from '@/session/session-store';
import type { MyAccount, MyDoctors, MyFile, MyHistory, MyRecord, MyVisits, Person, Queue } from './types';

/** The clinic confirms and moves visits too, so an open page asks again this often. */
const VISITS_REFRESH_MS = 60_000;
const QUEUE_REFRESH_MS = 30_000;

/** Everyone this login looks after. */
export const useMyPeople = () =>
  useQuery({
    queryKey: ['my', 'people'],
    queryFn: async () => (await read<{ people: Person[] }>('/v1/me/people')).people,
  });

export const useMyVisits = () =>
  useQuery({
    queryKey: ['my', 'visits'],
    queryFn: () => read<MyVisits>('/v1/me/visits'),
    refetchInterval: VISITS_REFRESH_MS,
  });

export const useMyDoctors = () =>
  useQuery({
    queryKey: ['my', 'doctors'],
    queryFn: () => read<MyDoctors>('/v1/me/doctors'),
  });

/** Free times are never shown from a saved copy, because someone else may have taken them. */
export const useMySlots = (doctorId: string | null, date: string, visitId?: string) =>
  useQuery({
    queryKey: ['my', 'slots', doctorId, date, visitId],
    queryFn: async () => {
      const query = `doctorId=${doctorId}&date=${date}${visitId ? `&visitId=${visitId}` : ''}`;
      return (await sessionStore.call<{ sessions: OpenSession[] }>(`/v1/me/slots?${query}`)).sessions;
    },
    enabled: doctorId !== null,
  });

/** Where a visit stands in today's queue. */
export const useQueue = (visitId: string, enabled: boolean) =>
  useQuery({
    queryKey: ['my', 'queue', visitId],
    queryFn: async () => (await sessionStore.call<{ queue: Queue | null }>(`/v1/me/visits/${visitId}/queue`)).queue,
    refetchInterval: QUEUE_REFRESH_MS,
    enabled,
  });

/** What belongs to one person. The record and the account open once the clinic has confirmed them. */
export const myRecord = (personId: string) =>
  queryOptions({
    queryKey: ['my', 'record', personId],
    queryFn: () => read<MyRecord>(`/v1/me/people/${personId}/record`),
  });

export const myAccount = (personId: string) =>
  queryOptions({
    queryKey: ['my', 'account', personId],
    queryFn: () => read<MyAccount>(`/v1/me/people/${personId}/account`),
  });

export const myHistory = (personId: string) =>
  queryOptions({
    queryKey: ['my', 'history', personId],
    queryFn: () => read<MyHistory>(`/v1/me/people/${personId}/history`),
  });

export const myFiles = (personId: string) =>
  queryOptions({
    queryKey: ['my', 'files', personId],
    queryFn: async () => (await read<{ files: MyFile[] }>(`/v1/me/people/${personId}/files`)).files,
  });

/** Sends one kind of change by a patient. These always need the clinic's answer. */
export function useMyChange<Input extends object, Result = unknown>(type: string) {
  const client = useQueryClient();
  const send = useSendOnce('/v1/me/operations');
  return useMutation({
    mutationFn: (input: Input) => send<Result>(type, input),
    onSettled: () => client.invalidateQueries(),
  });
}
