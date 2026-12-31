// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import { can, financialYear } from '@clinic/shared';
import { AppError } from '../../common/errors.ts';
import { clinicNow } from '../../db/clinic-time.ts';
import type { Queryable } from '../../db/pool.ts';
import { dropNews, queueBillNews } from '../notifications/notifications.service.ts';
import { operation } from '../operations/operation.ts';
import { findPatient } from '../patients/patients.repository.ts';
import { listServices } from '../services/services.repository.ts';
import { addBillInput, type Bill, type BillLine, cancelBillInput, changeDiscountInput, type NewLine } from './billing.schemas.ts';
import { settlePatient } from './billing.service.ts';
import * as bills from './bills.repository.ts';

export const addBill = operation({
  permission: 'payments.take',
  input: addBillInput,
  async run({ tx, session, audit }, { id, patientId, lines: wanted, discount, expectedTotal }) {
    if (discount > 0 && !can(session.user, 'payments.adjust')) {
      throw new AppError('not_allowed', 'Only the owner can give a discount.');
    }
    if (!(await findPatient(tx, patientId))) throw new AppError('not_found', 'We could not find that patient.');
    const lines = await priceLines(tx, patientId, wanted);
    const total = afterDiscount(lines, discount);
    if (total !== expectedTotal) {
      throw new AppError('conflict', 'A price has changed. Go back, check the new total and try again.');
    }
    const { today } = await clinicNow(tx);
    const number = await bills.nextNumber(tx, financialYear(today));
    await bills.insertBill(tx, { id, number, patientId, lines, discount, total, issuedOn: today, createdBy: session.user.id });
    await settlePatient(tx, patientId);
    const after = await bills.lockBill(tx, id);
    await audit({ action: 'bill.added', entity: 'patient', entityId: patientId, after });
    await queueBillNews(tx, patientId, id);
    return { id, number };
  },
});

export const changeDiscount = operation({
  permission: 'payments.adjust',
  input: changeDiscountInput,
  async run({ tx, audit }, { id, version, discount }) {
    const before = await requireOpen(tx, id, version);
    await bills.setDiscount(tx, id, { discount, total: afterDiscount(before.lines, discount) });
    await settlePatient(tx, before.patientId);
    const after = await bills.lockBill(tx, id);
    await audit({ action: 'bill.discounted', entity: 'patient', entityId: before.patientId, before, after });
    return {};
  },
});

/** The number stays used. Money already paid on the bill becomes the patient's advance. */
export const cancelBill = operation({
  permission: 'payments.adjust',
  input: cancelBillInput,
  async run({ tx, audit }, { id, version, reason }) {
    const before = await requireOpen(tx, id, version);
    await bills.cancelBill(tx, id, reason);
    await dropNews(tx, id);
    await settlePatient(tx, before.patientId);
    const after = await bills.lockBill(tx, id);
    await audit({ action: 'bill.cancelled', entity: 'patient', entityId: before.patientId, before, after });
    return {};
  },
});

async function priceLines(tx: Queryable, patientId: string, wanted: NewLine[]): Promise<BillLine[]> {
  const keys = wanted.map((line) => (line.kind === 'service' ? line.serviceId : line.treatmentId));
  if (new Set(keys).size !== keys.length) throw new AppError('invalid_input', 'Something is on this bill twice.');
  const services = await listServices(tx);
  const unbilled = await bills.listUnbilled(tx, patientId);
  return wanted.map((line): BillLine => {
    if (line.kind === 'service') {
      const service = services.find((one) => one.id === line.serviceId && one.active);
      if (!service) throw new AppError('conflict', 'The clinic no longer offers something on this bill. Please choose again.');
      const { title, price } = service;
      return { title, quantity: line.quantity, amount: price * line.quantity, serviceId: service.id, treatmentId: null };
    }
    const treatment = unbilled.find((one) => one.id === line.treatmentId);
    if (!treatment) throw new AppError('conflict', 'This treatment already has a bill. Go back and check it.');
    return { title: treatment.title, quantity: 1, amount: treatment.price, serviceId: null, treatmentId: treatment.id };
  });
}

function afterDiscount(lines: BillLine[], discount: number): number {
  const full = lines.reduce((sum, line) => sum + line.amount, 0);
  if (discount > full) throw new AppError('invalid_input', 'The discount is more than the bill.');
  return full - discount;
}

async function requireOpen(tx: Queryable, id: string, version: number): Promise<Bill> {
  const found = await bills.lockBill(tx, id);
  if (!found) throw new AppError('not_found', 'We could not find that bill.');
  if (found.cancelled) throw new AppError('conflict', 'This bill was already cancelled.');
  if (found.version !== version) {
    throw new AppError('conflict', 'Someone else just changed this bill. Go back, check it and try again.');
  }
  return found;
}
