// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import { uuidv7 } from '@clinic/shared';
import { AppError } from '../../common/errors.ts';
import { lock, Lock, type Pool, type Queryable, transaction } from '../../db/pool.ts';
import { GatewayError, type LinkState, type PaymentGateway } from '../../payment-gateways/gateway.ts';
import { insertEntry } from '../audit/audit.repository.ts';
import { dueOf, settlePatient } from '../billing/billing.service.ts';
import { listBills } from '../billing/bills.repository.ts';
import { cancelReceipt, insertPayment, lockReceipt } from '../billing/payments.repository.ts';
import { requireConfirmed } from '../me/records.service.ts';
import { queuePaymentNews } from '../notifications/notifications.service.ts';
import type { PaymentStatus, StartedPayment } from './online-payments.schemas.ts';
import * as online from './online-payments.repository.ts';

export interface PaymentDeps {
  db: Pool;
  gateway: PaymentGateway;
}

/** Razorpay allows no less than 15 minutes, PhonePe no more than an hour. A short life keeps old amounts from being paid. */
const OPEN_FOR_MS = 20 * 60 * 1000;
/** A page about to close is not worth opening again. */
const WORTH_REOPENING_MS = 5 * 60 * 1000;
/** Longer than the gateway may take to answer, so the attempt was cut off. */
const CUT_OFF_MS = 60 * 1000;
/** The gateway accepts nothing below one rupee. */
const LEAST = 100;

/** Opens a page to pay everything that is due, or finds the one already open. */
export async function startPayment(
  deps: PaymentDeps,
  userId: string,
  personId: string,
  amount: number,
): Promise<StartedPayment> {
  const { db, gateway } = deps;
  await requireConfirmed(db, userId, personId);
  let attempt = await prepare(db, userId, personId, amount);
  if (attempt.kind === 'outdated') {
    await withdraw(deps, attempt.payment);
    attempt = await prepare(db, userId, personId, amount);
  }
  if (attempt.kind === 'open') return attempt.started;
  if (attempt.kind === 'outdated') throw busy();

  const { id, description, expiresAt } = attempt;
  try {
    const link = await gateway.createLink({ reference: id, amount, description, expiresAt });
    await online.openPayment(db, id, { linkId: link.id, url: link.url });
    return { id, url: link.url };
  } catch (error) {
    // Nobody was given the address, so a page that was made after all cannot be paid.
    await online.closePayment(db, id);
    if (error instanceof GatewayError) {
      throw new AppError('internal', 'The payment page did not open. Please try again, or pay at the clinic.');
    }
    throw error;
  }
}

type Attempt =
  | { kind: 'new'; id: string; description: string; expiresAt: Date }
  | { kind: 'open'; started: StartedPayment }
  | { kind: 'outdated'; payment: online.OnlinePayment };

function prepare(db: Pool, userId: string, patientId: string, amount: number): Promise<Attempt> {
  return transaction(db, async (tx): Promise<Attempt> => {
    // No bill can change between checking the amount and saving the attempt.
    await lock(tx, Lock.write);
    const bills = await listBills(tx, patientId);
    if (dueOf(bills) !== amount) {
      throw new AppError('conflict', 'The amount to pay has just changed. Please check it and try again.');
    }
    if (amount < LEAST) throw new AppError('invalid_input', 'This is too little to pay online. Please pay at the clinic.');

    const earlier = await online.findUnfinished(tx, patientId);
    const now = Date.now();
    if (earlier?.status === 'creating') {
      if (now - earlier.createdAt.getTime() < CUT_OFF_MS) throw busy();
      await online.closePayment(tx, earlier.id);
    } else if (earlier) {
      const isUseful = earlier.amount === amount && earlier.expiresAt.getTime() - now > WORTH_REOPENING_MS;
      if (!isUseful) return { kind: 'outdated', payment: earlier };
      return { kind: 'open', started: { id: earlier.id, url: earlier.url! } };
    }
    const unpaid = bills.filter((bill) => !bill.cancelled && bill.total > bill.paid).map(({ number }) => number);
    const attempt = { id: uuidv7(), expiresAt: new Date(now + OPEN_FOR_MS) };
    await online.insertPayment(tx, { ...attempt, patientId, userId, amount });
    // Bill numbers only. What was treated is nobody else's business.
    return { kind: 'new', ...attempt, description: `Clinic bill ${unpaid.join(', ')}`.slice(0, 200) };
  });
}

/**
 * Closes a page whose amount is no longer right, unless someone has just paid on it. Where the provider
 * cannot close it, the page is only let go here: money that still arrives becomes an advance.
 */
async function withdraw(deps: PaymentDeps, payment: online.OnlinePayment): Promise<void> {
  try {
    if ((await checkPayment(deps, payment.id)) === 'open') await deps.gateway.cancelLink(payment.linkId!);
  } catch (error) {
    if (!(error instanceof GatewayError)) throw error;
    if (!error.isFinal) throw busy();
  }
  if ((await checkPayment(deps, payment.id)) === 'paid') {
    throw new AppError('conflict', 'An earlier payment has just arrived. Please check what is left to pay.');
  }
  await online.closePayment(deps.db, payment.id);
}

/** Asks the gateway how a payment stands, and records the money once it is there. */
export async function checkPayment({ db, gateway }: PaymentDeps, id: string): Promise<PaymentStatus> {
  const payment = await online.findPayment(db, id);
  if (!payment) throw new AppError('not_found', 'We could not find that payment.');
  if (payment.status === 'paid') return 'paid';
  if (!payment.linkId) return payment.status === 'closed' ? 'closed' : 'open';
  const link = await gateway.findLink(payment.linkId);
  if (link.status === 'paid') await recordPayment(db, id, link);
  if (link.status === 'closed') await online.closePayment(db, id);
  return link.status;
}

/** The same for the patient who is waiting. When the gateway is out of reach, what is known has to do. */
export async function checkMyPayment(deps: PaymentDeps, userId: string, id: string): Promise<PaymentStatus> {
  const payment = await online.findPayment(deps.db, id);
  if (payment?.userId !== userId) throw new AppError('not_found', 'We could not find that payment.');
  try {
    return await checkPayment(deps, id);
  } catch (error) {
    if (error instanceof GatewayError) return payment.status === 'creating' ? 'open' : payment.status;
    throw error;
  }
}

/** Safe to call again and from several places at once: only the first one adds the money. */
async function recordPayment(db: Pool, id: string, link: Extract<LinkState, { status: 'paid' }>): Promise<void> {
  await transaction(db, async (tx) => {
    await lock(tx, Lock.write);
    const payment = (await online.lockPayment(tx, id))!;
    if (payment.status === 'paid') return;
    const { patientId, userId } = payment;
    const { amount, paymentId, paidAt } = link;
    await insertPayment(tx, { receiptId: id, patientId, amount, mode: 'online', receivedBy: userId, at: paidAt });
    await online.markPaid(tx, id, paymentId);
    await settlePatient(tx, patientId);
    const after = { receiptId: id, amount, paymentId };
    await insertEntry(tx, { userId, deviceId: null }, { action: 'payment.online', entity: 'patient', entityId: patientId, after });
    await queuePaymentNews(tx, patientId, id, amount);
  });
}

/** Sends one refund, or asks how it is getting on. */
export async function processRefund({ db, gateway }: PaymentDeps, refund: online.OnlineRefund): Promise<void> {
  const { id, amount, gatewayRefundId, gatewayPaymentId: paymentId, isRetry } = refund;
  if (!isRetry) await online.markTried(db, id);
  try {
    const { id: givenId, status } = gatewayRefundId
      ? await gateway.findRefund(gatewayRefundId)
      : await gateway.refund({ paymentId, amount, key: id, isRetry });
    if (status === 'failed') await failRefund(db, id, 'The bank did not accept it.');
    else await online.saveRefund(db, id, { status, gatewayRefundId: givenId });
  } catch (error) {
    // A question that fails says nothing about the refund itself. Without a clear no, it is tried again.
    const isRefused = error instanceof GatewayError && error.isFinal && !gatewayRefundId;
    if (!isRefused) throw error;
    await failRefund(db, id, error.message);
  }
}

/** The money is still with the clinic, so its entry is cancelled and the patient's advance is back. */
async function failRefund(db: Pool, id: string, reason: string): Promise<void> {
  await transaction(db, async (tx: Queryable) => {
    await lock(tx, Lock.write);
    const receipt = await lockReceipt(tx, id);
    await online.saveRefund(tx, id, { status: 'failed', error: reason });
    if (!receipt || receipt.cancelled) return;
    await cancelReceipt(tx, id, { userId: receipt.byId, reason: `This money did not go back. ${reason}`.slice(0, 300) });
    await settlePatient(tx, receipt.patientId);
    await insertEntry(tx, { userId: null, deviceId: null }, {
      action: 'payment.refund_failed',
      entity: 'patient',
      entityId: receipt.patientId,
      after: { receiptId: id, amount: receipt.amount, reason },
    });
  });
}

const busy = () => new AppError('conflict', 'A payment page is just being opened. Please try again in a minute.');
