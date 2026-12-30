// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import type { SpecialtySetup } from './setup.ts';

/** Sample content. A practising dentist has to review it before a real clinic uses it. */
export const dental: SpecialtySetup = {
  specialty: 'dental',
  visitForm: [
    {
      key: 'problems',
      label: 'Problems',
      type: 'choices',
      options: ['Toothache', 'Sensitivity', 'Bleeding gums', 'Swelling', 'Broken tooth', 'Loose tooth', 'Bad breath', 'Check-up'],
    },
    { key: 'gums', label: 'Gums', type: 'choice', options: ['Healthy', 'Mild swelling', 'Bleeding', 'Gum disease'] },
    { key: 'cleaning', label: 'Brushing and cleaning', type: 'choice', options: ['Good', 'Fair', 'Poor'] },
    { key: 'findings', label: 'Findings', type: 'text', long: true },
    { key: 'numbing', label: 'Numbing injection given', type: 'yes_no' },
  ],
  services: [
    { title: 'Consultation', price: 40000 },
    { title: 'Cleaning', price: 120000 },
    { title: 'Filling', price: 150000, chart: 'teeth' },
    { title: 'Root canal', price: 650000, sessions: 3, gapDays: 7, chart: 'teeth' },
    { title: 'Crown', price: 800000, sessions: 2, gapDays: 10, chart: 'teeth' },
    { title: 'Tooth removal', price: 200000, chart: 'teeth' },
  ],
};
