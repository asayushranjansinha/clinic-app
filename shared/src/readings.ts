// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

/** One number that is stored and can be compared over time. */
interface ReadingPart {
  /** Saved as `health_readings.reading_type`. */
  type: string;
  label: string;
  /** Outside these limits it is a typing mistake, not a patient. */
  min: number;
  max: number;
}

interface ReadingKind {
  label: string;
  unit: string;
  /** Two parts for blood pressure, one for everything else. */
  parts: readonly ReadingPart[];
}

const single = (type: string, label: string, unit: string, min: number, max: number): ReadingKind => ({
  label,
  unit,
  parts: [{ type, label, min, max }],
});

/** Everything a visit form can measure. */
export const READINGS = {
  blood_pressure: {
    label: 'Blood pressure',
    unit: 'mmHg',
    parts: [
      { type: 'bp_upper', label: 'Upper', min: 40, max: 300 },
      { type: 'bp_lower', label: 'Lower', min: 20, max: 200 },
    ],
  },
  pulse: single('pulse', 'Pulse', 'per minute', 20, 250),
  temperature: single('temperature', 'Temperature', '°F', 85, 112),
  oxygen: single('oxygen', 'Oxygen', '%', 40, 100),
  sugar: single('sugar', 'Blood sugar', 'mg/dL', 20, 900),
  weight: single('weight', 'Weight', 'kg', 0.5, 350),
  height: single('height', 'Height', 'cm', 30, 250),
  pain: single('pain', 'Pain, from 0 to 10', 'of 10', 0, 10),
  bend: single('bend', 'How far it bends', 'degrees', 0, 180),
} as const satisfies Record<string, ReadingKind>;

export type ReadingName = keyof typeof READINGS;

export interface Reading {
  type: string;
  value: number;
}

const KINDS: readonly ReadingKind[] = Object.values(READINGS);

export function findReadingPart(type: string): (ReadingPart & { unit: string }) | null {
  for (const { unit, parts } of KINDS) {
    const part = parts.find((candidate) => candidate.type === type);
    if (part) return { ...part, unit };
  }
  return null;
}

/** For example "120/80 mmHg". Null when nothing of this kind was measured. */
export function formatReading(name: ReadingName, readings: readonly Reading[]): string | null {
  const { parts, unit }: ReadingKind = READINGS[name];
  const values = parts.map(({ type }) => readings.find((reading) => reading.type === type)?.value);
  if (values.every((value) => value === undefined)) return null;
  return `${values.map((value) => value ?? '–').join('/')} ${unit}`;
}
