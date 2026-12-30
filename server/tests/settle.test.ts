// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { type Money, type OpenBill, settle } from '../src/modules/billing/settle.ts';

const row = (id: string, amount: number, billId: string | null = null, refunded = 0): Money => ({ id, amount, billId, refunded });
const paid = (money: Money[], billId: string | null) =>
  money.filter((one) => one.billId === billId).reduce((sum, one) => sum + one.amount - one.refunded, 0);

test('an advance pays the first bill, then the next, and the rest stays an advance', () => {
  const money = settle([{ id: 'a', total: 300 }, { id: 'b', total: 500 }], [row('1', 1000)]);
  assert.deepEqual([paid(money, 'a'), paid(money, 'b'), paid(money, null)], [300, 500, 200]);
  assert.ok(money.filter((one) => one.id !== '1').every((one) => one.splitFrom === '1'));
});

test('a cancelled bill frees its money for the others', () => {
  const money = settle([{ id: 'b', total: 500 }], [row('1', 400, 'a'), row('2', 200, 'a')]);
  assert.deepEqual([paid(money, 'a'), paid(money, 'b'), paid(money, null)], [0, 500, 100]);
});

test('money already given back never pays a bill', () => {
  const money = settle([{ id: 'a', total: 100 }], [row('1', 100, null, 40)]);
  assert.deepEqual([paid(money, 'a'), paid(money, null)], [60, 0]);
  assert.equal(money.find((one) => one.id === '1')!.amount, 40);
});

test('no sequence of bills and payments loses a paisa or leaves both dues and an advance', () => {
  // A small repeatable generator, so a failure can be reproduced.
  let seed = 7;
  const random = (max: number) => (seed = (seed * 48271) % 2147483647) % max;
  for (let round = 0; round < 500; round += 1) {
    const bills: OpenBill[] = Array.from({ length: random(5) }, (_, i) => ({ id: `b${i}`, total: random(1000) }));
    const money = Array.from({ length: random(6) }, (_, i) => {
      const amount = 1 + random(800);
      const billId = random(2) ? `b${random(6)}` : null;
      return row(`m${i}`, amount, billId, billId ? 0 : random(amount + 1));
    });
    const settled = settle(bills, money);
    const sum = (rows: Money[]) => rows.reduce((all, one) => all + one.amount, 0);
    assert.equal(sum(settled), sum(money));
    assert.ok(settled.every((one) => one.amount > 0 && one.refunded <= one.amount && !(one.billId && one.refunded)));
    const due = bills.reduce((all, bill) => all + bill.total - paid(settled, bill.id), 0);
    assert.ok(bills.every((bill) => paid(settled, bill.id) <= bill.total));
    assert.ok(due === 0 || paid(settled, null) === 0);
    // Settling what is already settled changes nothing.
    assert.deepEqual(settle(bills, settled), settled);
  }
});
