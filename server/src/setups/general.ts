// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import type { SpecialtySetup } from './setup.ts';

/** Sample content. A practising physician has to review it before a real clinic uses it. */
export const general: SpecialtySetup = {
  specialty: 'general',
  visitForm: [
    {
      key: 'symptoms',
      label: 'Symptoms',
      type: 'choices',
      options: ['Fever', 'Cough', 'Cold', 'Sore throat', 'Headache', 'Body ache', 'Stomach pain', 'Loose motions', 'Vomiting', 'Tiredness', 'Dizziness', 'Breathlessness'],
    },
    { key: 'since', label: 'Since when', type: 'choice', options: ['Today', '2 to 3 days', 'A week', 'Longer'] },
    { key: 'blood_pressure', label: 'Blood pressure', type: 'reading', reading: 'blood_pressure' },
    { key: 'temperature', label: 'Temperature', type: 'reading', reading: 'temperature' },
    { key: 'pulse', label: 'Pulse', type: 'reading', reading: 'pulse' },
    { key: 'weight', label: 'Weight', type: 'reading', reading: 'weight' },
    { key: 'sugar', label: 'Blood sugar', type: 'reading', reading: 'sugar' },
    { key: 'diagnosis', label: 'Diagnosis', type: 'text' },
    {
      key: 'tests',
      label: 'Tests advised',
      type: 'choices',
      options: ['Blood count', 'Blood sugar', 'Cholesterol', 'Thyroid', 'Urine', 'Chest X-ray', 'ECG', 'Ultrasound'],
    },
  ],
  services: [
    { title: 'Consultation', price: 50000 },
    { title: 'Follow-up consultation', price: 30000 },
    { title: 'ECG', price: 40000 },
    { title: 'Wound dressing', price: 30000, sessions: 3, gapDays: 2, chart: 'body' },
    { title: 'Injection', price: 15000 },
  ],
};
