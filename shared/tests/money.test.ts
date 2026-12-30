// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { financialYear, formatMoney, parseMoney } from '../src/index.ts';

test('a financial year starts in April', () => {
  assert.equal(financialYear('2026-12-31'), '2627');
  assert.equal(financialYear('2027-03-31'), '2627');
  assert.equal(financialYear('2027-04-01'), '2728');
});

test('amounts are read and shown exactly', () => {
  assert.equal(parseMoney('3,500.5'), 350050);
  assert.equal(parseMoney('12.345'), null);
  assert.equal(formatMoney(350050), '₹3,500.50');
});
