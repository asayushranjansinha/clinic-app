// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import { cashToCount, formatMoney } from '@clinic/shared';
import { AppError } from '../../common/errors.ts';
import { clinicNow } from '../../db/clinic-time.ts';
import { CLINIC_ID } from '../clinic/clinic.repository.ts';
import { operation } from '../operations/operation.ts';
import { findPatient } from '../patients/patients.repository.ts';
import { cancelReceiptInput, closeCashInput, giveBackInput, takePaymentInput } from './billing.schemas.ts';
import { advanceOf, settlePatient } from './billing.service.ts';
import * as cash from './cash.repository.ts';
import * as payments from './payments.repository.ts';

/** Anything above what the patient owes is kept as an advance, because the money was really received. */
export const takePayment = operation({
  permission: 'payments.take',
  input: takePaymentInput,
  async run({ tx, session, at, audit }, { id, patientId, amount, mode, billId }) {
    if (!(await findPatient(tx, patientId))) throw new AppError('not_found', 'We could not find that patient.');
    await payments.insertPayment(tx, { receiptId: id, patientId, amount, mode, receivedBy: session.user.id, at });
    await settlePatient(tx, patientId, billId);
    await audit({ action: 'payment.taken', entity: 'patient', entityId: patientId, after: { receiptId: id, amount, mode, at } });
    return { id };
  },
});

/** Only an advance can be given back. To return money for a paid bill, cancel or discount the bill first. */
export const giveBack = operation({
  permission: 'payments.adjust',
  input: giveBackInput,
  async run({ tx, session, audit }, { id, patientId, amount, mode, reason }) {
    const money = await payments.listMoney(tx, patientId);
    const advance = advanceOf(money);
    if (amount > advance) {
      throw new AppError('conflict', `Only ${formatMoney(advance)} can be given back. Cancel or discount a bill first to return more.`);
    }
    const refund = { receiptId: id, patientId, mode, receivedBy: session.user.id, note: reason };
    let left = amount;
    for (const row of money.filter(({ billId }) => billId === null)) {
      const part = Math.min(left, row.amount - row.refunded);
      if (part > 0) await payments.insertRefund(tx, { ...refund, amount: part, refundOf: row.id });
      left -= part;
    }
    await audit({ action: 'payment.given_back', entity: 'patient', entityId: patientId, after: { receiptId: id, amount, mode, reason } });
    return { id };
  },
});

/** For an entry made by mistake. It counts as never having happened, but stays visible. */
export const cancelReceipt = operation({
  permission: 'payments.adjust',
  input: cancelReceiptInput,
  async run({ tx, session, audit }, { id, reason }) {
    const before = await payments.lockReceipt(tx, id);
    if (!before) throw new AppError('not_found', 'We could not find that payment.');
    if (before.cancelled) throw new AppError('conflict', 'This entry was already cancelled.');
    if (before.refunded > 0) {
      throw new AppError('conflict', 'Part of this payment was given back. Cancel that entry first.');
    }
    await payments.cancelReceipt(tx, id, { userId: session.user.id, reason });
    await settlePatient(tx, before.patientId);
    await audit({ action: 'payment.cancelled', entity: 'patient', entityId: before.patientId, before, after: { receiptId: id, reason } });
    return {};
  },
});

export const closeCash = operation({
  permission: 'cash.close',
  input: closeCashInput,
  async run({ tx, session, audit }, { day, expected, counted, note }) {
    const { today } = await clinicNow(tx);
    if (day > today) throw new AppError('invalid_input', 'That day has not started yet.');
    if (cashToCount(await cash.sumCash(tx, day)) !== expected) {
      throw new AppError('conflict', 'More cash came in or went out meanwhile. Check the new amount and count again.');
    }
    if (counted !== expected && !note) {
      throw new AppError('invalid_input', 'The cash does not match. Please write down why.');
    }
    const before = await cash.findClose(tx, day);
    await cash.saveClose(tx, { day, expected, counted, note, userId: session.user.id });
    await audit({ action: 'cash.counted', entity: 'clinic', entityId: CLINIC_ID, before, after: { day, expected, counted, note } });
    return {};
  },
});
