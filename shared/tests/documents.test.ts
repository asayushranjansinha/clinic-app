// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { billPage, describeMedicine, type Letterhead, type Medicine, prescriptionPage } from '../src/index.ts';

const clinic: Letterhead = { name: 'Lake Clinic', address: '12 Lake Road', phone: '+919800000000', logo: null };
const patient = { fullName: 'Asha <b>Roy</b>', about: '42 years, female', phone: null, allergies: ['Penicillin'] };
const medicine: Medicine = {
  name: 'Paracetamol 500',
  dose: '1 tablet',
  times: ['night', 'morning'],
  food: 'after',
  days: 5,
  note: null,
};

test('a medicine reads as one line, in the order of the day', () => {
  assert.equal(describeMedicine(medicine), '1 tablet, morning and night, after food, for 5 days');
  const weekly: Medicine = { ...medicine, times: [], food: 'any', days: null, note: 'once a week' };
  assert.equal(describeMedicine(weekly), '1 tablet, once a week');
});

test('a prescription shows who, what and the allergies, and escapes what people typed', () => {
  const doctor = { id: '1', name: 'Dr. Rao', specialty: 'general', registrationNo: 'WB-1' };
  const page = prescriptionPage(
    clinic,
    patient,
    { id: '1', visitId: '1', doctor, issuedOn: '2026-12-31', items: [medicine], advice: 'Drink "water" & rest' },
    '2027-01-07',
  );
  for (const text of ['Paracetamol 500', '5 days', 'Allergic to Penicillin', 'WB-1', '31 December 2026', '7 January 2027']) {
    assert.ok(page.includes(text), text);
  }
  assert.ok(!page.includes('<b>Roy'));
  assert.ok(page.includes('Drink &#34;water&#34; &#38; rest'));
  assert.ok(!/undefined|null|\[object/.test(page));
});

test('a bill shows what is left to pay, unless it was cancelled', () => {
  const lines = [{ title: 'Consultation', quantity: 2, amount: 100_000 }];
  const bill = { number: 'INV-1', issuedOn: '2026-12-31', lines, discount: 10_000, total: 90_000, paid: 40_000, cancelled: false };
  const page = billPage(clinic, patient, bill);
  assert.ok(page.includes('₹900') && page.includes('To pay') && page.includes('₹500'));
  const cancelled = billPage(clinic, patient, { ...bill, cancelled: true });
  assert.ok(cancelled.includes('was cancelled') && !cancelled.includes('To pay'));
});
