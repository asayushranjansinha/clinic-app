// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { after, before, beforeEach, test } from 'node:test';
import { uuidv7 } from '@clinic/shared';
import { checkDuePayments, sendDueRefunds } from '../src/modules/online-payments/jobs.ts';
import { GatewayError, type LinkState, type NewLink, type PaymentGateway, type RefundState } from '../src/payment-gateways/gateway.ts';
import { createClinic, type Reply, type TestClinic } from './clinic.ts';

const SECRET = 'webhook-secret-for-tests';
/** A consultation in the sample setup, in paise. */
const PRICE = 50000;

/** A gateway whose answers each test decides. */
const links = new Map<string, NewLink & { state: LinkState }>();
const refunds: Parameters<PaymentGateway['refund']>[0][] = [];
let isDown = false;
let answerRefund: () => RefundState = () => ({ id: `rfnd_${uuidv7()}`, status: 'done' });
const reach = () => {
  if (isDown) throw new GatewayError('No answer.', { isFinal: false });
};
const gateway: PaymentGateway = {
  async createLink(link) {
    reach();
    const id = `plink_${link.reference}`;
    links.set(id, { ...link, state: { status: 'open' } });
    return { id, url: `https://pay.test/${id}` };
  },
  async findLink(id) {
    reach();
    return links.get(id)!.state;
  },
  async cancelLink(id) {
    reach();
    const link = links.get(id)!;
    if (link.state.status !== 'open') throw new GatewayError('Already paid.', { isFinal: true });
    link.state = { status: 'closed' };
  },
  async refund(refund) {
    reach();
    refunds.push(refund);
    return answerRefund();
  },
  async findRefund() {
    reach();
    return answerRefund();
  },
};

let clinic: TestClinic;
let owner: string;
let reception: string;
let serviceId: string;
let phones = 0;

before(async () => {
  clinic = await createClinic({ RAZORPAY_WEBHOOK_SECRET: SECRET }, gateway);
  await clinic.addUser('+919844000001', { isOwner: true });
  await clinic.addUser('+919844000002', { isReception: true });
  owner = (await clinic.signIn('+919844000001')).accessToken;
  reception = (await clinic.signIn('+919844000002')).accessToken;
  const { services } = (await clinic.call('GET', '/v1/services', { token: reception })).body;
  serviceId = services.find((one: any) => one.title === 'Consultation' && one.specialty === 'general').id;
});
after(() => clinic.close());
beforeEach(() => {
  isDown = false;
  answerRefund = () => ({ id: `rfnd_${uuidv7()}`, status: 'done' });
  refunds.length = 0;
});

const deps = () => ({ db: clinic.pool, gateway });
const staff = (type: string, input: object, token = reception) =>
  clinic.call('POST', '/v1/operations', { token, body: { id: uuidv7(), type, input } });
function ok(reply: Reply): any {
  assert.equal(reply.status, 200, JSON.stringify(reply.body));
  return reply.body.result ?? reply.body;
}
function refused(status: number, reply: Reply, message?: RegExp): void {
  assert.equal(reply.status, status, JSON.stringify(reply.body));
  if (message) assert.match(reply.body.error.message, message);
}

interface Payer {
  token: string;
  person: string;
}

async function newPayer({ confirmed = true } = {}): Promise<Payer> {
  const phone = `+9198660${String((phones += 1)).padStart(5, '0')}`;
  const { accessToken: token } = await clinic.signInPatient(phone);
  const person = uuidv7();
  const details = { fullName: 'Meera Pillai', birthYear: 1990, gender: 'female', whatsappOk: false };
  const input = { id: person, relation: 'self', details };
  ok(await clinic.call('POST', '/v1/me/operations', { token, body: { id: uuidv7(), type: 'add_person', input } }));
  // The test is about money, so the check at the desk is done directly.
  if (confirmed) await clinic.pool.query('UPDATE patients SET access_confirmed_at = now(), access_confirmed_by = user_id WHERE id = $1', [person]);
  return { token, person };
}
const addBill = async (patientId: string): Promise<string> => {
  const id = uuidv7();
  const lines = [{ kind: 'service', serviceId, quantity: 1 }];
  ok(await staff('add_bill', { id, patientId, lines, discount: 0, expectedTotal: PRICE }));
  return id;
};
const start = ({ token, person }: Payer, amount = PRICE) =>
  clinic.call('POST', `/v1/me/people/${person}/payments`, { token, body: { amount } });
const statusOf = async ({ token }: Payer, id: string) => ok(await clinic.call('GET', `/v1/me/payments/${id}`, { token })).status;
const accountOf = async ({ person }: Payer) => ok(await clinic.call('GET', `/v1/patients/${person}/account`, { token: reception }));
const pays = (id: string) => {
  const link = links.get(`plink_${id}`)!;
  link.state = { status: 'paid', paymentId: `pay_${id}`, amount: link.amount, paidAt: new Date() };
};
const checkNow = () => clinic.pool.query('UPDATE online_payments SET next_check_at = now() WHERE next_check_at IS NOT NULL');

async function paidOnline(): Promise<Payer & { id: string; billId: string }> {
  const payer = await newPayer();
  const billId = await addBill(payer.person);
  const { id } = ok(await start(payer));
  pays(id);
  assert.equal(await statusOf(payer, id), 'paid');
  return { ...payer, id, billId };
}

test('a patient pays a bill online and it is marked as paid, once', async () => {
  const payer = await newPayer();
  await addBill(payer.person);
  const { id, url } = ok(await start(payer));
  assert.match(url, /^https:/);
  assert.equal(await statusOf(payer, id), 'open');
  assert.equal((await accountOf(payer)).due, PRICE);
  pays(id);
  // The waiting phone, the server's own check and Razorpay's call may all find it together.
  await checkNow();
  await Promise.all([statusOf(payer, id), statusOf(payer, id), checkDuePayments(deps())]);
  const { due, advance, receipts } = await accountOf(payer);
  assert.deepEqual([due, advance], [0, 0]);
  assert.deepEqual(receipts.map((one: any) => [one.id, one.mode, one.amount]), [[id, 'online', PRICE]]);
});

test('the payment page is told bill numbers, never names or treatments', async () => {
  const payer = await newPayer();
  await addBill(payer.person);
  const { id } = ok(await start(payer));
  const { description } = links.get(`plink_${id}`)!;
  assert.match(description, /^Clinic bill INV-\d{4}-\d{4}$/);
});

test('money is found even when the patient closes the app', async () => {
  const payer = await newPayer();
  await addBill(payer.person);
  const { id } = ok(await start(payer));
  pays(id);
  isDown = true;
  await checkNow();
  await checkDuePayments(deps());
  assert.equal(await statusOf(payer, id), 'open');
  isDown = false;
  await checkNow();
  await checkDuePayments(deps());
  assert.equal((await accountOf(payer)).due, 0);
});

test('a payment that arrives after the page closed still counts', async () => {
  const payer = await newPayer();
  await addBill(payer.person);
  const { id } = ok(await start(payer));
  links.get(`plink_${id}`)!.state = { status: 'closed' };
  assert.equal(await statusOf(payer, id), 'closed');
  pays(id);
  await checkNow();
  await checkDuePayments(deps());
  assert.equal((await accountOf(payer)).due, 0);
});

test('only one page is open at a time, always with the right amount', async () => {
  const payer = await newPayer();
  await addBill(payer.person);
  refused(409, await start(payer, PRICE - 1), /just changed/);
  const first = ok(await start(payer));
  assert.deepEqual(ok(await start(payer)), first);
  await addBill(payer.person);
  refused(409, await start(payer), /just changed/);
  const second = ok(await start(payer, PRICE * 2));
  assert.notEqual(second.id, first.id);
  assert.equal(links.get(`plink_${first.id}`)!.state.status, 'closed');
  // Paid at the last moment, before a new bill made this page outdated.
  pays(second.id);
  await addBill(payer.person);
  refused(409, await start(payer, PRICE * 3), /just arrived/);
  assert.equal((await accountOf(payer)).due, PRICE);
});

test('where a page cannot be closed, money still paid on it becomes an advance', async () => {
  const payer = await newPayer();
  await addBill(payer.person);
  const first = ok(await start(payer));
  await addBill(payer.person);
  const { cancelLink } = gateway;
  gateway.cancelLink = async () => {};
  try {
    const second = ok(await start(payer, PRICE * 2));
    pays(second.id);
    assert.equal(await statusOf(payer, second.id), 'paid');
  } finally {
    gateway.cancelLink = cancelLink;
  }
  pays(first.id);
  await checkNow();
  await checkDuePayments(deps());
  const { due, advance } = await accountOf(payer);
  assert.deepEqual([due, advance], [0, PRICE]);
});

test('two taps at once open one page', async () => {
  const payer = await newPayer();
  await addBill(payer.person);
  const replies = await Promise.all([start(payer), start(payer)]);
  assert.ok(replies.some(({ status }) => status === 200));
  const { rows } = await clinic.pool.query("SELECT 1 FROM online_payments WHERE patient_id = $1 AND status <> 'closed'", [payer.person]);
  assert.equal(rows.length, 1);
});

test('when Razorpay is out of reach, the patient can simply try again', async () => {
  const payer = await newPayer();
  await addBill(payer.person);
  isDown = true;
  refused(500, await start(payer), /did not open/);
  isDown = false;
  ok(await start(payer));
});

test('patients pay only for their own people, after the clinic has confirmed them', async () => {
  const payer = await newPayer();
  await addBill(payer.person);
  const { id } = ok(await start(payer));
  const stranger = await newPayer();
  refused(404, await start({ token: stranger.token, person: payer.person }));
  refused(404, await clinic.call('GET', `/v1/me/payments/${id}`, { token: stranger.token }));
  refused(403, await start({ token: reception, person: payer.person }));
  refused(403, await start(await newPayer({ confirmed: false })));
});

test('staff can neither enter nor cancel an online payment', async () => {
  const payer = await paidOnline();
  refused(400, await staff('take_payment', { id: uuidv7(), patientId: payer.person, amount: 100, mode: 'online', billId: null }));
  refused(409, await staff('cancel_receipt', { id: payer.id, reason: 'Mistake' }, owner), /really moved/);
});

test('the owner sees online money apart from what staff collected', async () => {
  const before = ok(await clinic.call('GET', '/v1/reports/collections', { token: owner }));
  await paidOnline();
  const after = ok(await clinic.call('GET', '/v1/reports/collections', { token: owner }));
  assert.equal(after.received.online - before.received.online, PRICE);
  assert.deepEqual(after.byStaff, before.byStaff);
});

const giveBack = (payer: Payer, amount: number, token = owner) =>
  staff('give_back', { id: uuidv7(), patientId: payer.person, amount, mode: 'online', reason: 'Visit cancelled' }, token);
const cancelBill = async (id: string) => ok(await staff('cancel_bill', { id, version: 1, reason: 'Visit cancelled' }, owner));
const refundNow = async () => {
  await clinic.pool.query("UPDATE online_refunds SET next_try_at = now() WHERE status IN ('queued', 'pending')");
  await sendDueRefunds(deps());
};

test('the owner gives online money back to where it came from', async () => {
  const payer = await paidOnline();
  refused(409, await giveBack(payer, 100), /Only ₹0/);
  await cancelBill(payer.billId);
  assert.equal((await accountOf(payer)).onlineAdvance, PRICE);
  refused(403, await giveBack(payer, 100, reception));
  refused(409, await giveBack(payer, PRICE + 1));
  ok(await giveBack(payer, 20000));
  await refundNow();
  await refundNow();
  assert.deepEqual(refunds.map(({ paymentId, amount }) => [paymentId, amount]), [[`pay_${payer.id}`, 20000]]);
  const { advance, onlineAdvance } = await accountOf(payer);
  assert.deepEqual([advance, onlineAdvance], [30000, 30000]);
});

test('a refund without a clear answer is asked again with the same key', async () => {
  const payer = await paidOnline();
  await cancelBill(payer.billId);
  ok(await giveBack(payer, PRICE));
  answerRefund = () => {
    throw new GatewayError('No answer.', { isFinal: false });
  };
  await refundNow();
  answerRefund = () => ({ id: `rfnd_${payer.id}`, status: 'done' });
  await refundNow();
  assert.equal(refunds.length, 2);
  assert.equal(refunds[0]!.key, refunds[1]!.key);
  assert.deepEqual(refunds.map(({ isRetry }) => isRetry), [false, true]);
  assert.equal((await accountOf(payer)).advance, 0);
});

test('a refund that is turned down gives the patient the advance back', async () => {
  const payer = await paidOnline();
  await cancelBill(payer.billId);
  ok(await giveBack(payer, PRICE));
  answerRefund = () => ({ id: `rfnd_${payer.id}`, status: 'pending' });
  await refundNow();
  assert.equal((await accountOf(payer)).advance, 0);
  answerRefund = () => ({ id: `rfnd_${payer.id}`, status: 'failed' });
  await refundNow();
  const { advance, receipts } = await accountOf(payer);
  assert.equal(advance, PRICE);
  assert.match(receipts.find((one: any) => one.kind === 'refund').cancelReason, /did not go back/);
  answerRefund = () => {
    throw new GatewayError('Your account does not have enough balance.', { isFinal: true });
  };
  ok(await giveBack(payer, PRICE));
  await refundNow();
  assert.equal((await accountOf(payer)).advance, PRICE);
});

test('Razorpay’s calls count only with the right signature', async () => {
  const payer = await newPayer();
  await addBill(payer.person);
  const { id } = ok(await start(payer));
  pays(id);
  const payload = JSON.stringify({ event: 'payment_link.paid', payload: { payment_link: { entity: { reference_id: id } } } });
  const send = (signature: string, body = payload) =>
    clinic.app.inject({
      method: 'POST',
      url: '/v1/webhooks/razorpay',
      headers: { 'content-type': 'application/json', 'x-razorpay-signature': signature },
      payload: body,
    });
  const sign = (body: string) => createHmac('sha256', SECRET).update(body).digest('hex');
  assert.equal((await send('00')).statusCode, 403);
  assert.equal((await accountOf(payer)).due, PRICE);
  assert.equal((await send(sign(payload))).statusCode, 200);
  assert.equal((await send(sign(payload))).statusCode, 200);
  assert.deepEqual([(await accountOf(payer)).due, (await accountOf(payer)).receipts.length], [0, 1]);
  const other = JSON.stringify({ event: 'something.else', payload: {} });
  assert.equal((await send(sign(other), other)).statusCode, 200);
});
