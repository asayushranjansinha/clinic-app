// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

import { addDays } from '@clinic/shared';
import { useState } from 'react';
import { Choice } from '@/ui/choice';
import { DayField } from '@/ui/moment-field';

const GAPS = [
  { days: 3, label: '3 days' },
  { days: 7, label: '1 week' },
  { days: 14, label: '2 weeks' },
  { days: 30, label: '1 month' },
];
const NEVER = 'never';
const OTHER = 'other';
const OPTIONS = [
  { value: NEVER, label: 'Not needed' },
  ...GAPS.map(({ days, label }) => ({ value: String(days), label })),
  { value: OTHER, label: 'Another day' },
];

interface ReturnDayProps {
  value: string | null;
  today: string;
  onChange: (day: string | null) => void;
}

/** When the patient should be seen again. */
export function ReturnDay({ value, today, onChange }: ReturnDayProps) {
  const [isPicking, setIsPicking] = useState(false);
  const usual = GAPS.find(({ days }) => addDays(today, days) === value);
  const selected = value === null ? NEVER : isPicking || !usual ? OTHER : String(usual.days);
  const choose = (option: string) => {
    setIsPicking(option === OTHER);
    if (option === NEVER) onChange(null);
    else if (option === OTHER) onChange(value ?? addDays(today, 7));
    else onChange(addDays(today, Number(option)));
  };
  return (
    <>
      <Choice label="When should they come back?" options={OPTIONS} selected={[selected]} onToggle={choose} />
      {value !== null && selected === OTHER && (
        <DayField label="Come back by" value={value} earliest={addDays(today, 1)} onChange={onChange} />
      )}
    </>
  );
}
