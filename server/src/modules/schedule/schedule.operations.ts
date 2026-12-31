// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import { hoursOn } from '@clinic/shared';
import { AppError } from '../../common/errors.ts';
import { clinicNow } from '../../db/clinic-time.ts';
import type { Queryable } from '../../db/pool.ts';
import { violates } from '../../db/violations.ts';
import { countOutsideHours, followSession } from '../appointments/appointments.repository.ts';
import { queueDelayNews } from '../messages/messages.service.ts';
import { operation } from '../operations/operation.ts';
import * as schedule from './schedule.repository.ts';
import {
  addTimeOffInput,
  type Hours,
  type NewHours,
  removeHoursInput,
  removeTimeOffInput,
  saveHoursInput,
  setDelayInput,
} from './schedule.schemas.ts';

/**
 * Adds hours or changes existing ones, on one or more days at once. Like every change here that
 * can shorten a doctor's day, it reports how many coming visits no longer fit.
 */
export const saveHours = operation({
  permission: 'schedule.manage',
  input: saveHoursInput,
  async run({ tx, audit }, { doctorId, replaces, weekdays, ...hours }) {
    if (!(await schedule.findDoctor(tx, doctorId))) {
      throw new AppError('not_found', 'We could not find that doctor.');
    }
    const before = await lockAsSeen(tx, doctorId, replaces);
    // Cleared first, so the old hours never count as an overlap with the new ones.
    await schedule.deactivateHours(tx, before.map(({ id }) => id));
    const after = await writeDays(tx, { doctorId, weekdays, hours, before });
    await followSession(tx, after.map(({ id }) => id));
    await audit({ action: 'hours.changed', entity: 'user', entityId: doctorId, before, after });
    return { outsideHours: await countOutsideHours(tx, doctorId) };
  },
});

export const removeHours = operation({
  permission: 'schedule.manage',
  input: removeHoursInput,
  async run({ tx, audit }, { doctorId, hours }) {
    const before = await lockAsSeen(tx, doctorId, hours);
    await schedule.deactivateHours(tx, before.map(({ id }) => id));
    await audit({ action: 'hours.removed', entity: 'user', entityId: doctorId, before });
    return { outsideHours: await countOutsideHours(tx, doctorId) };
  },
});

export const addTimeOff = operation({
  permission: 'schedule.manage',
  input: addTimeOffInput,
  async run({ tx, session, audit }, input) {
    if (!(await schedule.findDoctor(tx, input.doctorId))) {
      throw new AppError('not_found', 'We could not find that doctor.');
    }
    const after = await schedule.insertTimeOff(tx, input, session.user.id);
    if (!after) throw new AppError('invalid_input', 'That time has already passed. Choose a later one.');
    await audit({ action: 'time_off.added', entity: 'user', entityId: input.doctorId, after });
    return { outsideHours: await countOutsideHours(tx, input.doctorId) };
  },
});

export const removeTimeOff = operation({
  permission: 'schedule.manage',
  input: removeTimeOffInput,
  async run({ tx, audit }, { id }) {
    const found = await schedule.findTimeOff(tx, id);
    if (!found) throw new AppError('not_found', 'That time off was already removed.');
    await schedule.deleteTimeOff(tx, id);
    await audit({ action: 'time_off.removed', entity: 'user', entityId: found.doctorId, before: found.timeOff });
    return {};
  },
});

/** Tells waiting patients how far behind the doctor is, in the session going on or the next one today. */
export const setDelay = operation({
  permission: 'schedule.manage',
  input: setDelayInput,
  async run({ tx, session, at, audit }, { doctorId, minutes }) {
    const doctor = await schedule.findDoctor(tx, doctorId);
    if (!doctor) throw new AppError('not_found', 'We could not find that doctor.');
    const { today, time } = await clinicNow(tx, at);
    const sessions = hoursOn(doctor, today);
    // Patients may still be waiting after the last session should have ended.
    const current = sessions.find(({ closesAt }) => closesAt > time) ?? sessions.at(-1);
    if (minutes > 0 && !current) throw new AppError('conflict', `${doctor.name} has no working hours today.`);
    const delay = minutes > 0 && current ? { minutes, until: current.closesAt } : null;
    await schedule.saveDelay(tx, { doctorId, day: today, delay, setBy: session.user.id });
    const until = delay?.until ?? doctor.delay?.until;
    const isNews = delay?.minutes !== doctor.delay?.minutes || delay?.until !== doctor.delay?.until;
    if (until && isNews) {
      await queueDelayNews(tx, { doctorId, day: today, until, minutes, sentBy: session.user.id });
    }
    const action = delay ? 'doctor.late' : 'doctor.on_time';
    await audit({ action, entity: 'user', entityId: doctorId, before: doctor.delay, after: delay });
    return {};
  },
});

/** Locks the hours, and refuses if anyone changed them since they were opened. */
async function lockAsSeen(
  tx: Queryable,
  doctorId: string,
  seen: { id: string; version: number }[],
): Promise<Hours[]> {
  const current = await schedule.lockHours(tx, doctorId, seen.map(({ id }) => id));
  const unchanged = seen.every(({ id, version }) => current.some((h) => h.id === id && h.version === version));
  if (!unchanged) {
    throw new AppError('conflict', 'Someone else changed these hours. Go back, check them and try again.');
  }
  return current;
}

async function writeDays(
  tx: Queryable,
  { doctorId, weekdays, hours, before }: { doctorId: string; weekdays: number[]; hours: NewHours; before: Hours[] },
): Promise<Hours[]> {
  const written: Hours[] = [];
  try {
    for (const weekday of weekdays) {
      const existing = before.find((day) => day.weekday === weekday);
      written.push(
        existing
          ? await schedule.updateHours(tx, existing.id, hours)
          : await schedule.insertHours(tx, { doctorId, weekday, hours }),
      );
    }
  } catch (error) {
    if (!violates(error, 'doctor_hours_do_not_overlap')) throw error;
    throw new AppError('conflict', 'The doctor already has hours at that time on one of these days.');
  }
  return written;
}
