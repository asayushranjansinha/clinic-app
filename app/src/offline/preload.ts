// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import { addDays, can } from '@clinic/shared';
import { sessionStore } from '@/session/session-store';
import { connection } from './connection';
import {
  read,
  readAccount,
  readDay,
  readDoctors,
  readLatestPrescription,
  readPatient,
  readPatientVisits,
  readRecord,
  readSlots,
} from './reads';
import { saved } from './saved';
import { stillToSee } from './show-waiting';

const FRESH_MS = 30 * 60 * 1000;
/** A pause between requests, so keeping copies never slows down the person using the app. */
const PAUSE_MS = 250;

const pause = () => new Promise((resolve) => setTimeout(resolve, PAUSE_MS));

let running = false;

/**
 * Keeps copies of what today and tomorrow need: the lists, the free times and the
 * pages of everyone still to be seen. Stops as soon as the connection does.
 */
export async function preload(): Promise<void> {
  const state = sessionStore.getState();
  if (running || state.status !== 'signedIn') return;
  const { user, audience, termsPending } = state.session;
  if (audience !== 'staff' || termsPending) return;

  const isStillSignedIn = () => {
    const now = sessionStore.getState();
    return now.status === 'signedIn' && now.session.user.id === user.id;
  };
  const fetchUnlessFresh = async (path: string, load: () => Promise<unknown>) => {
    if (!connection.isOnline() || !isStillSignedIn()) throw new Error('Stopped');
    if (saved.isFresh(path, FRESH_MS)) return;
    await load();
    await pause();
  };

  running = true;
  try {
    saved.deleteOld();
    const { today, doctors } = await readDoctors();
    const visits = [];
    for (const date of [today, addDays(today, 1)]) {
      visits.push(...(await readDay(date)).appointments);
      for (const { id } of doctors) {
        await fetchUnlessFresh(`/v1/slots?doctorId=${id}&date=${date}`, () => readSlots(id, date));
      }
    }
    if (can(user, 'clinical.read')) await fetchUnlessFresh('/v1/setup', () => read('/v1/setup'));
    for (const id of stillToSee(visits)) {
      const path = `/v1/patients/${id}`;
      await fetchUnlessFresh(path, () => readPatient(id));
      await fetchUnlessFresh(`${path}/appointments`, () => readPatientVisits(id));
      if (can(user, 'clinical.read')) await fetchUnlessFresh(`${path}/record`, () => readRecord(id));
      else if (can(user, 'prescriptions.print')) {
        await fetchUnlessFresh(`${path}/prescription`, () => readLatestPrescription(id));
      }
      if (can(user, 'payments.take')) await fetchUnlessFresh(`${path}/account`, () => readAccount(id));
    }
  } catch {
    // Copies are a convenience. The next round picks up where this one stopped.
  } finally {
    running = false;
  }
}
