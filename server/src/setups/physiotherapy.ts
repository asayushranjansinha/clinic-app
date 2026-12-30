// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import type { SpecialtySetup } from './setup.ts';

/** Sample content. A practising physiotherapist has to review it before a real clinic uses it. */
export const physiotherapy: SpecialtySetup = {
  specialty: 'physiotherapy',
  visitForm: [
    { key: 'pain', label: 'Pain', type: 'reading', reading: 'pain' },
    { key: 'bend', label: 'How far it bends', type: 'reading', reading: 'bend' },
    {
      key: 'therapy',
      label: 'Done today',
      type: 'choices',
      options: ['Stretching', 'Strengthening', 'Heat', 'Ice', 'Ultrasound', 'TENS', 'Massage', 'Balance work', 'Taping'],
    },
    { key: 'home_exercises', label: 'Exercises for home', type: 'text', long: true },
    { key: 'progress', label: 'Compared with last time', type: 'choice', options: ['Better', 'Same', 'Worse'] },
  ],
  services: [
    { title: 'First assessment', price: 60000 },
    { title: 'Single session', price: 50000, chart: 'body' },
    { title: 'Package of 5 sessions', price: 225000, sessions: 5, gapDays: 3, chart: 'body' },
    { title: 'Package of 10 sessions', price: 400000, sessions: 10, gapDays: 3, chart: 'body' },
  ],
};
