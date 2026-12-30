// Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

/** A drawing on which a place on the body can be marked. Each kind needs its own code. */
export type ChartKind = 'none' | 'teeth' | 'body';

interface SiteGroup {
  label: string;
  sites: readonly string[];
}

const count = (from: number, to: number): string[] =>
  Array.from({ length: Math.abs(to - from) + 1 }, (_, i) => String(from < to ? from + i : from - i));

/** Dentists' numbering, laid out as seen when facing the patient. */
export const ADULT_TEETH: readonly SiteGroup[] = [
  { label: 'Upper right', sites: count(18, 11) },
  { label: 'Upper left', sites: count(21, 28) },
  { label: 'Lower right', sites: count(48, 41) },
  { label: 'Lower left', sites: count(31, 38) },
];
export const MILK_TEETH: readonly SiteGroup[] = [
  { label: 'Upper right', sites: count(55, 51) },
  { label: 'Upper left', sites: count(61, 65) },
  { label: 'Lower right', sites: count(85, 81) },
  { label: 'Lower left', sites: count(71, 75) },
];
export const BODY_AREAS: readonly SiteGroup[] = [
  { label: 'Head and back', sites: ['Head', 'Face', 'Neck', 'Upper back', 'Lower back', 'Chest', 'Belly'] },
  {
    label: 'Left side',
    sites: ['Left shoulder', 'Left arm', 'Left elbow', 'Left wrist', 'Left hand', 'Left hip', 'Left thigh', 'Left knee', 'Left leg', 'Left ankle', 'Left foot'],
  },
  {
    label: 'Right side',
    sites: ['Right shoulder', 'Right arm', 'Right elbow', 'Right wrist', 'Right hand', 'Right hip', 'Right thigh', 'Right knee', 'Right leg', 'Right ankle', 'Right foot'],
  },
];

const SITES: Record<ChartKind, ReadonlySet<string>> = {
  none: new Set(),
  teeth: new Set([...ADULT_TEETH, ...MILK_TEETH].flatMap(({ sites }) => sites)),
  body: new Set(BODY_AREAS.flatMap(({ sites }) => sites)),
};

export const isSiteOf = (chart: ChartKind, site: string) => SITES[chart].has(site);

/** Lasting conditions that can be marked on each chart. */
export const CONDITIONS: Record<ChartKind, readonly string[]> = {
  none: [],
  teeth: ['Missing', 'Filled', 'Decayed', 'Crown', 'Root canal done', 'Implant', 'Loose', 'Broken'],
  body: ['Old injury', 'Past surgery', 'Implant', 'Stiff', 'Weak', 'Swollen', 'Scar', 'Skin mark'],
};

/** For example "Tooth 36, 37" or "Left knee". Empty when no place is marked. */
export function describeSites(chart: ChartKind, sites: readonly string[]): string {
  if (sites.length === 0) return '';
  const names = sites.join(', ');
  return chart === 'teeth' ? `${sites.length === 1 ? 'Tooth' : 'Teeth'} ${names}` : names;
}
