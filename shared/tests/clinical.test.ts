// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  describeSites,
  findWrongAnswer,
  type FormField,
  formatMoney,
  formatReading,
  isSiteOf,
  parseMoney,
  readingTypesOf,
  toggleOption,
} from '../src/index.ts';

const fields: FormField[] = [
  { key: 'diagnosis', label: 'Diagnosis', type: 'text' },
  { key: 'days', label: 'Days', type: 'number', min: 0, max: 90 },
  { key: 'symptoms', label: 'Symptoms', type: 'choices', options: ['Fever', 'Cough'] },
  { key: 'since', label: 'Since', type: 'date' },
  { key: 'bp', label: 'Blood pressure', type: 'reading', reading: 'blood_pressure' },
];

test('answers must fit their question, and may be left out', () => {
  assert.equal(findWrongAnswer(fields, {}), null);
  assert.equal(findWrongAnswer(fields, { diagnosis: 'Flu', days: 3, symptoms: ['Cough'], since: '2026-12-28' }), null);
  assert.equal(findWrongAnswer(fields, { diagnosis: '  ' }), 'Diagnosis');
  assert.equal(findWrongAnswer(fields, { days: 91 }), 'Days');
  assert.equal(findWrongAnswer(fields, { symptoms: ['Cough', 'Cough'] }), 'Symptoms');
  assert.equal(findWrongAnswer(fields, { symptoms: ['Rash'] }), 'Symptoms');
  assert.equal(findWrongAnswer(fields, { since: '2026-13-01' }), 'Since');
  assert.equal(findWrongAnswer(fields, { bp: 120 }), 'Blood pressure');
  assert.equal(findWrongAnswer(fields, { other: 'x' }), 'other');
});

test('blood pressure is two numbers shown as one', () => {
  assert.deepEqual(readingTypesOf(fields), ['bp_upper', 'bp_lower']);
  const both = [{ type: 'bp_upper', value: 120 }, { type: 'bp_lower', value: 80 }];
  assert.equal(formatReading('blood_pressure', both), '120/80 mmHg');
  assert.equal(formatReading('blood_pressure', both.slice(0, 1)), '120/– mmHg');
  assert.equal(formatReading('weight', both), null);
});

test('sites belong to their own chart', () => {
  assert.ok(isSiteOf('teeth', '36') && isSiteOf('teeth', '85') && isSiteOf('body', 'Left knee'));
  assert.ok(!isSiteOf('teeth', '19') && !isSiteOf('teeth', 'Left knee') && !isSiteOf('none', '36'));
  assert.equal(describeSites('teeth', ['36', '37']), 'Teeth 36, 37');
});

test('money survives being typed and shown', () => {
  assert.equal(parseMoney('3,500'), 350000);
  assert.equal(parseMoney('₹ 99.5'), 9950);
  for (const wrong of ['', '-5', '1.234', 'ten', '1e5']) assert.equal(parseMoney(wrong), null, wrong);
  assert.equal(formatMoney(12345600), '₹1,23,456');
  assert.equal(formatMoney(9950), '₹99.50');
});

test('"None of these" never stands beside another option', () => {
  assert.deepEqual(toggleOption(['Fever'], 'None of these'), ['None of these']);
  assert.deepEqual(toggleOption(['None of these'], 'Cough'), ['Cough']);
  assert.deepEqual(toggleOption(['Fever', 'Cough'], 'Fever'), ['Cough']);
  const health: FormField[] = [{ key: 'health', label: 'Health', type: 'choices', options: ['Asthma', 'None of these'] }];
  assert.equal(findWrongAnswer(health, { health: ['None of these'] }), null);
  assert.equal(findWrongAnswer(health, { health: ['Asthma', 'None of these'] }), 'Health');
});
