// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { can, normalisePhone, uuidv7 } from '../src/index.ts';

test('phone numbers are accepted in the ways people type them', () => {
  for (const typed of ['9876543210', '098765 43210', '+91 98765-43210', '919876543210']) {
    assert.equal(normalisePhone(typed), '+919876543210', typed);
  }
  for (const wrong of ['', '12345', '1234567890', '98765432101', '+14155550100', 'abc']) {
    assert.equal(normalisePhone(wrong), null, wrong);
  }
});

test('uuidv7 is valid and sorts by time', () => {
  const earlier = uuidv7(1_800_000_000_000);
  const later = uuidv7(1_800_000_000_001);
  assert.match(earlier, /^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
  assert.ok(earlier < later);
});

test('an owner reads clinical records only when also a doctor', () => {
  const owner = { isOwner: true, isDoctor: false, isReception: false };
  assert.equal(can(owner, 'clinical.read'), false);
  assert.equal(can({ ...owner, isDoctor: true }, 'clinical.read'), true);
});

test('reception prints prescriptions but cannot read clinical notes', () => {
  const reception = { isOwner: false, isDoctor: false, isReception: true };
  assert.equal(can(reception, 'prescriptions.print'), true);
  assert.equal(can(reception, 'clinical.read'), false);
  assert.equal(can(reception, 'payments.adjust'), false);
});
